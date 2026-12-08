"""Isolated v44 synthetic experiment. No production imports, deployment or database access."""
import argparse, hashlib, itertools, json, random, re
from pathlib import Path
from collections import Counter

ROOT = Path(__file__).resolve().parent
CATALOG = json.loads((ROOT / "catalog.json").read_text(encoding="utf-8"))
DEPTS = tuple(CATALOG)
SLICES = {"train": slice(0,6), "validation": slice(6,8), "test": slice(8,10)}
TARGETS = {"train": (10000,20000,10000,10000,10000), "validation": (500,1000,500,500,1000), "test": (2000,4000,1500,1500,1000)}
# Distinct framing pools by partition. Shared civic vocabulary is intentional; incident families are disjoint.
FRAMES = {
"train": [
["bhai", "salam", "sir", "yaar", "janab", "dekho", "arz hai", "khuda ke liye", "sun lo", "meherbani", "admin sahab", "koi sun raha hai"],
["براہ کرم", "السلام علیکم", "جناب", "بھائی", "میری گزارش ہے", "محترم", "توجہ دیں", "خدارا", "ذرا سنیں"],
["please", "hello", "sir", "kindly", "I am reporting this", "attention please", "to the team", "could you help", "urgent request", "for your attention"]],
"validation": [
["hamari bhi sunen", "ab zara idhar dekhein", "kya koi hai", "umeed hai sunoge", "ap se guzarish", "is baat ka notice lo", "dobara bata raha hun", "thora tawajjo"],
["ہماری بھی سنیں", "ذرا ادھر دیکھیں", "امید ہے سنیں گے", "دوبارہ بتا رہا ہوں", "اس کا نوٹس لیں"],
["following up", "need someone to check", "a resident writing in", "raising this again", "can someone investigate", "requesting attention"]],
"test": [
["ajeeb haal hai", "kab tak aisa chalega", "kisko bolen ab", "hadd ho gai", "sunte kyun nahi", "koi jawab dega", "bas ab dekh lo", "uff", "masla suno", "chor do yaar", "kamal hai", "ab aur kitna"],
["آخر کب تک", "کسی کو تو بتائیں", "حد ہو گئی", "کوئی جواب دے گا", "اب کیا کریں", "عجیب حال ہے", "مسئلہ سنیں"],
["how much longer", "this is getting ridiculous", "who should we tell", "can this be dealt with", "still waiting", "another frustrating day", "what are we supposed to do", "no one has answered"]]
}
TIMES = [
["aaj", "kal se", "subah se", "raat se", "kaafi arse se", "roz", "pichlay haftay se", "kaee din se"] + [f"{n} din se" for n in range(1,31)],
["آج", "کل سے", "صبح سے", "رات سے", "کافی عرصے سے", "روز", "پچھلے ہفتے سے"] + [f"{n} دن سے" for n in range(1,31)],
["today", "since yesterday", "since morning", "since last night", "for weeks", "every day", "since last week"] + [f"for {n} days" for n in range(1,31)]]
ENDINGS = {
"train": [["theek karwa do","koi action lo","kab theek hoga","please banda bhejo","ab masla hal karo","jaldi dekho","koi hal nikalo","report likh lo","team bhej do","reply dein"],["درست کر دیں","کارروائی کریں","کب ٹھیک ہوگا","عملہ بھیجیں","مسئلہ حل کریں","جواب دیں"],["please fix this","send a crew","take action","can it be repaired","look into this","please respond","we need help"]],
"validation": [["kitna intezar karen","check karwa dein","ab kuch karen","koi update batao","ye masla dekh lein"],["کتنا انتظار کریں","چیک کروائیں","کوئی اطلاع دیں","اب کچھ کریں"],["when will someone attend","please investigate","need an update","can you look at it"]],
"test": [["kab le jaoge","kab change karoge","akhir kab hoga","kis ko kahun","abhi tak koi nhi aya","is ka kya karoge","koi jawab nhi","bas iska hal chahiye"],["آخر کب ہوگا","کس کو کہیں","ابھی تک کوئی نہیں آیا","اس کا حل چاہیے","کوئی جواب نہیں"],["when are you coming","who is responsible for this","still no response","what will you do about it","can we get this sorted"]]
}
NEUTRAL = [
["pehle bhi bataya tha", "ghar walay tang hain", "roz ka kaam mushkil hai", "bachay pareshan hain", "koi jawab nahi mila", "samajh nahi aa raha kis se baat karen", "main phir se likh raha hun", "hum bohat der se intezar kar rahe hain", "bhai paisay aur waqt dono zaya ho rahe hain"],
["پہلے بھی بتایا تھا", "گھر والے تنگ ہیں", "روز کا کام مشکل ہے", "بچے پریشان ہیں", "کوئی جواب نہیں ملا", "سمجھ نہیں آ رہا کس سے بات کریں"],
["I reported this before", "our household is frustrated", "daily routines are difficult", "nobody has replied", "we have waited a long time", "we do not know whom to ask"]]
CONNECT = [["aur alag masla ye hai", "iske ilawa", "ek aur alag problem", "doosri taraf"],["اور الگ مسئلہ یہ ہے","اس کے علاوہ","دوسرا مسئلہ"],["a separate issue is","independently","another problem is"]]
DENY = [["ye baat ghalat hai ke", "ab ye masla nahi hai ke"],["یہ بات درست نہیں کہ","اب یہ مسئلہ نہیں کہ"],["it is not true that","there is no current issue that"]]
RESOLVED = [["pehle ye masla tha ke", "purani complaint thi ke"],["پہلے یہ مسئلہ تھا کہ","پرانی شکایت تھی کہ"],["the earlier issue was that","previously we reported that"]]
FIXED = ["magar woh ab theek ho chuka hai", "مگر وہ اب ٹھیک ہو چکا ہے", "but that issue has now been fixed"]
CONSEQUENCES = {
"kelectric": [["is wajah se ghar ki motor nahi chalti","اس وجہ سے گھر کی موٹر نہیں چلتی","as a result our electric water pump cannot run"],["is se fridge band ho jata hai","اس سے فریج بند ہو جاتا ہے","as a result the fridge stops running"]],
"kwsc": [["is wajah se pani sarak par phail raha","اس وجہ سے پانی سڑک پر پھیل رہا ہے","as a result water spreads onto the road"],["is se ghar ki safai mushkil hai","اس سے گھر کی صفائی مشکل ہے","as a result it is hard to clean the house"]],
"kmc": [["is se gariyan ruk jati hain","اس سے گاڑیاں رک جاتی ہیں","as a result vehicles get delayed"]],
"ssgc": [["is se khana nahi pak raha","اس سے کھانا نہیں پک رہا","as a result we cannot cook"]],
"sswmb": [["is se badbu aur makhiyan hain","اس سے بدبو اور مکھیاں ہیں","as a result there is a bad smell and flies"]],
"sbca": [["is wajah se rahgeer dar rahe hain","اس وجہ سے راہ گیر ڈر رہے ہیں","as a result passers-by are frightened"]]
}
VAGUE = {
"train": [["masla hai samajh nahi aa raha","halat buri hain kuch karo","koi department sun nahi raha"],["مسئلہ ہے سمجھ نہیں آ رہا","حالات خراب ہیں کچھ کریں"],["something is wrong but I cannot tell what","there is a problem please help"]],
"validation": [["yahan kya ho raha pata nahi","kisi cheez ki complaint karni hai"],["یہاں کیا ہو رہا ہے معلوم نہیں","کسی چیز کی شکایت ہے"],["I cannot identify the fault","unsure what service is affected"]],
"test": [["samajh hi nahi arha kis ka masla","bas ye theek karwao pata nahi kya hai","koi to zara dekh jaye"],["سمجھ نہیں آ رہا کس کا مسئلہ ہے","یہ ٹھیک کروائیں پتہ نہیں کیا ہے"],["no idea what is broken","cannot tell what has failed","someone needs to look at this"]]
}
NOISE = [("nahi","nhi"),("raha","rha"),("rahi","rhi"),("gaya","gya"),("gayi","gyi"),("hai","hy"),("pani","paani"),("bijli","bijlee"),("kharcha","khrcha"),("theek","thik"),("bohat","bht"),("karwa","krwa"),("transformer","transfarmer"),("kachra","kachraa"),("gutter","gatar"),("sarak","sadak"),("chulhay","chulhe"),("imarat","imart")]
REGRESSION = [
"humare ghar 5 din se bijli nhi aarahi meter ke paise sath wale nhi dete or meter humara bhi kaat ke le gae",
"5 din se transformer jala howa kab le jaoge",
"transformer ki d urr gayi hai kab change karoge"]
def normalized(s):
    return re.sub(r"[^\w\u0600-\u06ff]+"," ",s.lower()).strip()
def render(split, rng, bucket, forced=None):
    lang=rng.choices([0,1,2], [78,12,10])[0]
    first=forced or rng.choice(DEPTS)
    def issue(dept):
        f,*texts=rng.choice(CATALOG[dept][SLICES[split]])
        return f"{dept}:{f}", texts[lang]
    fam, sentence=issue(first)
    fams=[fam]; labels=[first]; review=False
    if bucket=="dual":
        second=rng.choice([d for d in DEPTS if d!=first]); f,s=issue(second); fams.append(f);labels.append(second)
        sentence += " "+rng.choice(CONNECT[lang])+" "+s
    elif bucket=="causal":
        sentence += " "+rng.choice(CONSEQUENCES[first])[lang]
    elif bucket=="negated_resolved":
        second=rng.choice([d for d in DEPTS if d!=first]);f,s=issue(second);fams.append(f)
        if rng.random()<.5: sentence=rng.choice(DENY[lang])+" "+s+". "+sentence
        else: sentence=rng.choice(RESOLVED[lang])+" "+s+" "+FIXED[lang]+". "+sentence
    elif bucket=="review":
        review=True
        if rng.random()<.55:
            for d in rng.sample([d for d in DEPTS if d!=first],2):
                f,s=issue(d);fams.append(f); labels.append(d);sentence+=" "+rng.choice(CONNECT[lang])+" "+s
        else:
            sentence=rng.choice(VAGUE[split][lang]);fams=["review:vague:"+split];labels=[]
    if lang==0 and rng.random()<.18:
        sentence=rng.choice(["saale","bc","ghatiya system","lanat hai","bakwas","dafa karo"])+", "+sentence
    time=rng.choice(TIMES[lang]); start=rng.choice(FRAMES[split][lang]); end=rng.choice(ENDINGS[split][lang])
    text=rng.choice([f"{start}, {time} {sentence}. {end}",f"{sentence} {time} — {start} {end}",f"{time} {sentence}. {end}. {start}"])
    if rng.random()<.30:
        filler=rng.sample(NEUTRAL[lang],rng.randint(1,min(5,len(NEUTRAL[lang]))))
        text=(". ".join(filler)+". "+text) if rng.random()<.5 else (text+". "+". ".join(filler))
    if lang==0:
        for a,b in NOISE:
            if rng.random()<.33: text=re.sub(r"\b"+a+r"\b",b,text,flags=re.I)
        if rng.random()<.06: text=text.replace(" ","",1)
    return {"text":text,"expected":sorted(labels),"review":review,"bucket":bucket,"families":sorted(fams),"language":["roman_urdu","urdu","english"][lang]}
def build(out):
    out.mkdir(parents=True,exist_ok=True)
    seen=set(map(normalized,REGRESSION)); counts={}; family_sets={}
    for split, target in TARGETS.items():
        rng=random.Random({"train":44001,"validation":44002,"test":44003}[split])
        plan=[("single",d,target[0]) for d in DEPTS]+[(b,None,n) for b,n in zip(["dual","causal","negated_resolved","review"],target[1:])]
        records=[]
        for bucket,dept,n in plan:
            done=0; attempts=0
            while done<n:
                attempts+=1
                if attempts>n*30: raise RuntimeError(f"insufficient unique records {split} {bucket} {dept} {done}")
                rec=render(split,rng,bucket,dept); key=normalized(rec["text"])
                if key in seen: continue
                if not 1<=len(rec["text"].split())<=200: continue
                seen.add(key);records.append(rec);done+=1
        rng.shuffle(records)
        family_sets[split]={f for r in records for f in r["families"]}
        file=out/f"{split}.jsonl"; file.write_text("".join(json.dumps(r,ensure_ascii=False)+"\n" for r in records),encoding="utf-8")
        counts[split]={"count":len(records),"bucket":dict(Counter(r["bucket"] for r in records)),"language":dict(Counter(r["language"] for r in records)),"family_count":len(family_sets[split]),"sha256":hashlib.sha256(file.read_bytes()).hexdigest()}
        print(split,counts[split],flush=True)
    for a,b in itertools.combinations(family_sets,2):
        assert not family_sets[a]&family_sets[b],(a,b,family_sets[a]&family_sets[b])
    assert counts["train"]["count"]==110000 and counts["test"]["count"]==20000
    (out/"regression.jsonl").write_text("".join(json.dumps({"text":s,"expected":["kelectric"],"review":False,"bucket":"user_regression"},ensure_ascii=False)+"\n" for s in REGRESSION),encoding="utf-8")
    (out/"manifest.json").write_text(json.dumps({"counts":counts,"normalized_exact_overlap":0,"family_overlap":0,"synthetic":True,"warning":"Generated from 60 issue families and shared wording; no independent human validation, no guarantee of real-world generalization. User examples quarantined from all generation."},indent=2))
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("--out",type=Path,required=True);build(p.parse_args().out)
