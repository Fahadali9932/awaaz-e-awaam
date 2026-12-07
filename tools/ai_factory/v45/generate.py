"""Synthetic Roman Urdu challenge corpus, separate from all V44 fitting and calibration."""
import argparse, hashlib, itertools, json, random, re
from pathlib import Path
from collections import Counter

CAT=json.loads(Path(__file__).with_name("sindh_catalog.json").read_text(encoding="utf-8"))
DEPTS=list(CAT)
PLAN={"single":72000,"dual":24000,"causal":10000,"causal_independent":8000,"negated":8000,"resolved":6000,"review_triple":3000,"review_vague":2000,"review_out_of_scope":1500,"review_conflict":1500}
assert sum(PLAN.values())==136000
LOCATIONS=["Orangi","Liaquatabad","Korangi","Lyari","Malir","Baldia","New Karachi","Nazimabad","Gulshan","Gulistan e Jauhar","Saddar","Keamari","Landhi","Shah Faisal","Surjani","Memon Goth","Bhains Colony","SITE","Machar Colony","Kharadar","Garden","Safoora","Gadap","Ibrahim Hyderi","Manghopir","Maripur","North Karachi","Federal B Area","Mehran Town","Clifton","Manzoor Colony","Dalmia","Golimar","Pak Colony","Shershah","Ranchore Line"]
TIME=["kal se","suba se","parson se","fajr ke bad","raat ke 2 bajay se","jumay se","pichle haftay se","mahina hone ko aya","sehri ke time se","school khulne se pehle se","barish ke bad se","dupehar se","raat se","maghrib ke waqt se","aaj phir","kaafi din ho gaye","eid ke bad se","poore weekend se","jab se khudai hui","pehle bhi hua tha"]+[f"{n} din se" for n in range(2,31)]
OPEN=["bhai meri bat suno","yar bas karo","saeen meherbani","ada zara suno","sain hite ye haal hai","bhala ab kya karein","koi Allah ka banda sunega","sir itni si baat hai","arrey yaar","suno zara","kasam se tang aa gaye","oye koi hai","ab kis ko bolun","hamari taraf bhi nazar karo","janab arz sun lein","saiin khuda ka wasta","aap logon ko kab se keh rahe","ye kia mazak chal rha","maazrat lekin ab bardasht nhi","main seedhi baat karta hun","admin sahab","baji main ye report kar rhi hun"]
END=["ab banda bhejoge ya nahi","aakhir kab tak","iska kuch karo na","bhai jawab to do","kab badloge","bas theek karwa do","kis department ko kahun","sain hal karayo","itna sa kaam bhi nahi hota","dobara mat taal dena","kya hum insaan nahi","koi to zimmedar hoga","ticket likh kar band mat karna","hamari shikayat note kro","aap batao ab kahan jayen","please ab aur delay mat karo","sirf photo mat lena kaam karna","akhir isko kab dekhenge","yeh bhi koi jeena hai","aapki team kab ayegi","kaam karna hai ya nahi","bas issue solve chahiye","bhai kya karen","abhi koi available hai","reply ka intezar hai","saeen madad kayo","please urgent check karain"]
CONTEXT=["pehle bhi call ki thi magar jawab nahi mila","ghar walon ne mujhe kaha online likh do","ammi keh rahi hain ab kisi ko batao","mohalle ke log roz poochte hain kya hua","main office jane se pehle report kar raha","meri duty late ho rahi hai","kal bhi wapis aya to wahi haal tha","sab ek doosre pe baat daal dete hain","tax dene ke bawajood ye haal hai","hum koi ehsan nahi mang rahe","ticket pe pehle sirf noted likha tha","do dafa chakkar laga chuka hun","aaj kisi ne kaha website pe complaint karo","sab log khamosh hain is liye main likh raha","is se ghar ka routine bigar gaya","pehle socha khud theek ho jayega","bachay bhi pareshan hain","hum logon ke paas aur koi zariya nahi","mere paas waqt kam hai","main roz yahan se guzarta hun","padosi bhi isi baat se pareshan hain","ab ki dafa koi practical hal chahiye","itna intezar karna parta hai","koi phone tak nahi uthata","sarkar ko awaam ka khayal karna chahiye","hum se har dafa wahi details poochte hain","jitni baar batao koi progress nahi hoti"]
ABUSE=["bc kya system hai","saale nikammay","chutiya bana rahe ho","lanat hai aisi service pe","haramkhoron kaam karo","ghatiya intezam hai","kameenon ko koi fikr nahi","bakwas band karo","bkl kab sunoge","beghairat system","dafa karo ye drama","dimagh ki d urr gai hai"]
SEPARATE=["aur doosri alag shikayat ye","waise aik alag masla aur sun lo","iske ilawa separate issue","ye to hua pehla ab doosra","doosri jagah ek aur fault hai","aur haan ek independent problem bhi hai","alag se report likho ke","is ke baghair bhi dusra masla hai","pehla ye aur dusra ye","plus doosra kaam bhi karwana hai"]
NEGATE=["ye ilzam ghalat hai ke {x}, aisa koi current masla nahi","log keh rahe the {x} lekin maine dekha wo baat sach nahi","{x} wali khabar ghalat hai, asal complaint kuch aur hai","main {x} ki shikayat nahi kar raha, ye wala issue nahi hai","padosi bol raha tha {x}, magar check karne par aisa kuch nahi mila","{x} ka shak tha lekin confirm ho gya aisa fault hai hi nahi"]
RESOLVE=["pehle {x} ka issue tha ab wo mukammal theek ho gaya","purana masla {x} tha, us pe kaam ho chuka ab koi fault nahi","{x} wali purani complaint close ho chuki hai","jo {x} wala issue bataya tha wo resolve hai ab","pichli dafa {x} tha magar ab theek chal raha","{x} ka kaam ho gya tha, uski nayi report nahi chahiye"]
CAUSAL={
"kelectric":["isi ki waja se ghar ki pani wali motor bhi nahi chal rhi, motor ya pani supply ka alag fault nahi","supply na hone se fridge aur pump dono band, dono cheezen theek hain","electric supply wapis aaye to motor se tanki bhi bhar jayegi"],
"kwsc":["us se sarak geeli rehti hai magar road khud nahi tooti","isi wajah se badbu aur machhar ho gaye, kachre ka alag masla nahi","pani isi fault se gali mein khara hai road repair ka issue nahi"],
"kmc":["isi tooti road ki waja se traffic ruk rha, signal theek chal rha","is se school jane walon ko chalne mein mushkil hoti","isi damage se rickshay guzarte hue hilte hain"],
"ssgc":["isi supply fault ki waja se chulha nahi jalta, chulha khud theek hai","is ke sabab khana nahi pak pa raha","gas aaye to ghar ka chulha chal jayega"],
"sswmb":["kachre ki waja se badbu aur makhiyan hain, sewer line theek hai","isi jama waste ki smell ghar tak aa rahi","is kachre se guzarna mushkil hai, road damage nahi hai"],
"sbca":["is structural khatre ki waja se log dar rahe hain road kharab nahi","isi imarat ke khatre se rahgeer side se jate","is structural masle ki wajah se rehna khaufnak ho gaya"]
}
# Only use universally applicable causal consequences for a known underlying fault.
# Non-supply electricity and gas incidents use general consequences instead of invented outages.
VAGUE=["ye dekho hamari taraf kya ho rha mujhe khud nahi pata","saeen hite maslo aa par samajh nahi aa rha kis cheez ka","koi cheez theek nahi chal rhi kya hua hai nahi maloom","bas banda bhejo mujhe fault ka naam nahi pata","ghar ke bahar kuch awaz aati hai maloom nahi kahan se","kuch leak ho rha hai lekin pani hai ya gas maloom nahi","ek ajeeb smell hai kahan se aa rhi pata nahi","meter ka masla hai kis utility ka meter hai mujhe nahi pata","pipeline ka fault lagta hai par gas ya water kuch confirm nahi","road side kuch ghalat hua hai exact fault dekh nahi paya","samajh nahi aa rha ke kya report likhun","bohat takleef hai lekin masla identify nahi kar sakta"]
OUT=["mera mobile chori ho gya police report karwani hai","private dukandar ne qarz wapis nahi kia","school ki fees zyada le rahe","mera bank ATM card block ho gaya","hospital mein appointment nahi mil rhi","sim ka signal nahi aa rha telecom company ko bolo","visa application ka jawab nahi aya","private taxi driver ne zyada fare lia","mere employer ne salary nahi di","online order mein ghalat saman bheja","private fridge kharab hai electrician chahiye","mobile app ka password bhool gaya","zameen ki virasat ka private dispute hai","courier parcel kho gaya"]
NOISE={"nahi":["nhi","nai","ni","nae"],"hai":["hy","h","he"],"hain":["hen","hn","hain"],"raha":["rha","ra"],"rahi":["rhi","ri"],"gaya":["gya","gea"],"gayi":["gyi","gai"],"pani":["paani","pany"],"bijli":["bijlee","bjali"],"transformer":["transfarmer","transfrm","trnsformer"],"meter":["metar","mitar"],"gutter":["gatar","guter"],"kachra":["kachraa","kachraa","kachera"],"sarak":["sadak","sark"],"theek":["thk","thik"],"kyun":["q","kyu"],"kharab":["khrab","kharb"],"chulha":["chula","choolha"],"imarat":["imart","emarat"],"pressure":["presher","prshar"],"khadda":["khada","khada"],"supply":["suply","saply"]}
STYLES=["fragment","voice_note","angry","polite","narrative","question","reverse_order","broken_spaces","misspelling","code_switch","sindhi_influenced","minimal","timeline","long_narrative","complaint_followup","bureaucratic","contradictory_punctuation"]
def normalize(s): return re.sub(r"[^\w]+"," ",s.lower()).strip()
def masked(s): return re.sub(r"\b\d+\b","<n>",normalize(s))
def issue(rng,dept):
    fam,text=rng.choice(CAT[dept]);return dept+":"+fam,text
def causal(rng,dept,fam):
    if dept=="kelectric" and fam.split(":")[1] not in {"supply_cut","phase","feeder","loadshedding","fuse","underground_cable","street_supply","wrong_disconnection","burnt_transformer","transformer_oil","reconnection","meter_removed","transformer_overload"}:
        return "isi electrical fault ki waja se ghar wale pareshan hain, pani ka alag issue nahi"
    if dept=="ssgc" and fam.split(":")[1] not in {"no_gas","pressure","cut_gas","gas_flame","main_valve","air_in_pipe","reconnection","gas_shutdown","gas_distributor","gas_outage"}:
        return "isi gas fault se log pareshan hain, koi pani supply ka fault nahi"
    if dept=="kwsc" and fam.split(":")[1] in {"dry_tap","weak_pressure","cut_connection","water_schedule","water_meter","water_billing","uneven_supply","hydrant","water_pump_station","dirty_water","cross_connection","valve"}:
        return "isi water service ke masle ki waja se ghar walay pareshan hain, bijli ka fault nahi"
    return rng.choice(CAUSAL[dept])
def style_text(rng,body,style):
    loc=rng.choice(LOCATIONS); tm=rng.choice(TIME); start=rng.choice(OPEN);end=rng.choice(END);ctx=rng.choice(CONTEXT)
    if style=="fragment": text=f"{loc}. {body}. {tm}. {end}"
    elif style=="voice_note": text=f"han matlab {start} dekhein {ctx} to {body} samjhe ap {end}"
    elif style=="angry": text=f"{rng.choice(ABUSE)} {tm} {body} {end}"
    elif style=="polite": text=f"assalam o alaikum janab {loc} ki taraf {body}. meherbani kar ke dekh lein, {tm} ye haal hai"
    elif style=="narrative": text=f"{ctx}. {tm} {loc} mein {body}. {end}"
    elif style=="question": text=f"{end}? {body}, {tm} ho gaye {start}?"
    elif style=="reverse_order": text=f"{end} {ctx}. {body}. {loc} side se report hai"
    elif style=="broken_spaces": text=f"{start} {tm} {body} {end}";text=re.sub(r"\b(nahi|nhi|hai|he|raha|rahi)\s+",r"\1",text,count=2)
    elif style=="misspelling": text=f"{body} {tm} {end} {ctx}"
    elif style=="code_switch": text=f"bro please check {loc} side {body} issue abhi pending hai {tm} se, {end}"
    elif style=="sindhi_influenced": text=f"{rng.choice(['saeen','ada','saiin','bhala ada','sain meherbani'])} {loc} hite {body} {tm} se, {rng.choice(['madad kayo','zara dekh lo','hal karayo','meherbani karo'])} {end}"
    elif style=="minimal": text=f"{body} {tm} {rng.choice(['?','!!','kab?','koi hai?'])} {loc}"
    elif style=="timeline": text=f"pehli report ka koi jawab nahi mila. {tm} se: {body}. {ctx}. {end}"
    elif style=="long_narrative":
        # Preserve label-bearing text intact; no unrelated actionable issues in filler.
        a=rng.sample(CONTEXT, rng.randint(8,16));mid=rng.randint(2,len(a)-2)
        text=". ".join(a[:mid]+[f"{loc} mein {tm} {body}"]+a[mid:]+[end])
    elif style=="complaint_followup": text=f"{start}, pehle bhi complaint ki thi abhi bhi {body}. {ctx}. {loc}, {tm}. {end}"
    elif style=="bureaucratic": text=f"mohtaram zimmedaran, {loc} ke ilaqay se guzarish hai ke {body}. {tm} se ye baat report kar rahe hain. {end}"
    else: text=f"{start}??? {body} // {tm}... {end}!!! {loc}"
    if style in ("misspelling","broken_spaces","voice_note","angry","sindhi_influenced","fragment"):
        for a,options in NOISE.items():
            if rng.random()<(.60 if style=="misspelling" else .32):
                text=re.sub(r"\b"+a+r"\b",rng.choice(options),text,flags=re.I)
    if style=="misspelling" and rng.random()<.25:
        text=re.sub(r"\b(kab|bhai|yaar|bohat|jaldi)\b",lambda m:m.group(0)+m.group(0)[-1]*rng.randint(1,3),text,count=1)
    return text.strip()
def make(rng,bucket,forced=None):
    d=forced or rng.choice(DEPTS);f,body=issue(rng,d);labels=[d];families=[f];review=False
    if bucket in ("dual","causal_independent","negated","resolved","review_conflict"):
        d2=rng.choice([x for x in DEPTS if x!=d]);f2,s=issue(rng,d2);families.append(f2)
        if bucket in ("dual","causal_independent"):
            if bucket=="causal_independent":body += ", "+causal(rng,d,f)
            if rng.random()<.5:body=f"{body}. {rng.choice(SEPARATE)}: {s}"
            else:body=f"{s}. {rng.choice(SEPARATE)}: {body}"
            labels.append(d2)
        elif bucket in ("negated","resolved"):
            other=rng.choice(NEGATE if bucket=="negated" else RESOLVE).format(x=s)
            body=rng.choice([f"{other}. asal current complaint: {body}",f"{body}. {other}"])
        else:
            # Explicitly unresolved conflicting reports about one unidentified incident.
            body=f"log keh rahe hain {body}, doosre bolte hain {s}, dono baatein confirm nahi, asal fault kya hai maloom nahi, pehle verify karo"
            labels=[];review=True
    elif bucket=="causal":body=f"{body}. {causal(rng,d,f)}"
    elif bucket=="review_triple":
        for d2 in rng.sample([x for x in DEPTS if x!=d],2):
            f2,s=issue(rng,d2);families.append(f2);labels.append(d2);body+=f". {rng.choice(SEPARATE)}: {s}"
        review=True
    elif bucket=="review_vague":body=rng.choice(VAGUE);labels=[];families=["vague"];review=True
    elif bucket=="review_out_of_scope":body=rng.choice(OUT);labels=[];families=["out_of_scope"];review=True
    style=rng.choice(STYLES)
    return {"text":style_text(rng,body,style),"expected":sorted(labels),"review":review,"bucket":bucket,"style":style,"families":sorted(families)}
def main(out,prior):
    rng=random.Random(45136000);out.mkdir(parents=True,exist_ok=True)
    # Freeze benchmark without inspecting prediction results. No direct or normalized exact overlap.
    seen=set()
    for name in ("train.jsonl","validation.jsonl","test.jsonl","regression.jsonl"):
        for line in (prior/name).open(encoding="utf-8"):
            seen.add(normalize(json.loads(line)["text"]))
    prior_count=len(seen);counts=Counter();styles=Counter();deptcounts=Counter();families=set();skeletons=set();lengths=Counter();attempts=0
    plan=[("single",d,12000) for d in DEPTS]+[(k,None,n) for k,n in PLAN.items() if k!="single"]
    outpath=out/"stress.jsonl"
    with outpath.open("w",encoding="utf-8") as file:
        for bucket,dept,n in plan:
            done=0;local_attempt=0
            while done<n:
                attempts+=1;local_attempt+=1
                if local_attempt>n*50:raise RuntimeError(f"unique sample generation exhausted: {bucket} {dept} {done}")
                r=make(rng,bucket,dept);key=normalize(r["text"])
                if key in seen or not 1<=len(r["text"].split())<=200:continue
                seen.add(key);skeletons.add(masked(r["text"]));r["id"]=f"V45-{sum(counts.values())+1:06d}"
                file.write(json.dumps(r,ensure_ascii=False)+"\n")
                counts[bucket]+=1;styles[r["style"]]+=1;families.update(r["families"]);done+=1
                if bucket=="single":deptcounts[dept]+=1
                w=len(r["text"].split());lengths["1-15" if w<=15 else "16-35" if w<=35 else "36-80" if w<=80 else "81-125" if w<=125 else "126-200"]+=1
            print("Completed",bucket,dept,done,flush=True)
    assert dict(counts)==PLAN and sum(deptcounts.values())==72000
    manifest={"rows":sum(counts.values()),"buckets":dict(counts),"single_departments":dict(deptcounts),"styles":dict(styles),"word_lengths":dict(lengths),"distinct_scenarios":len(families),"number_masked_unique_texts":len(skeletons),"prior_normalized_texts":prior_count,"normalized_exact_overlap":0,"duplicate_normalized_texts":0,"sha256":hashlib.sha256(outpath.read_bytes()).hexdigest(),"attempts":attempts,"synthetic":True,"limitations":["Not actual citizen submissions or independently native-speaker validated.","144 hand-authored issue descriptions are recombined with style and context pools; 136,000 unique texts do not imply 136,000 independent semantic scenarios.","Conceptual issue families overlap V44 training by design; exact text overlap excluded, paraphrase and template overlap not guaranteed absent.","Sindhi-influenced wording is an approximation, not representative of all Sindhi speakers."]}
    (out/"manifest.json").write_text(json.dumps(manifest,indent=2));print("V45_MANIFEST",json.dumps(manifest),flush=True)
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("--out",type=Path,required=True);p.add_argument("--prior",type=Path,required=True);a=p.parse_args();main(a.out,a.prior)
