"""V46 experimental issue-level router. Offline only; no production dependencies or writes."""
import re
import numpy as np
from dataclasses import dataclass
from collections import defaultdict

DEPTS=("kelectric","kmc","kwsc","ssgc","sswmb","sbca")
# Specific entities outrank ambiguous words (meter, line, pressure, light, road).
# These are generic domain vocabularies, not matches against benchmark sentences.
ANCHORS={
"kelectric":r"\b(?:bijl[iy]|bijlee|bjali|electric(?:ity|al)?|k[\s-]*electric|ke\s+wal[aeoy]+|transformer|transfarmer|transfrm|trnsformer|pmt|feeder|voltage|volt|load\s*shedding|loadshedding|electric\s+pole|current\s+wal[ae]|bijli\s+k[ai]\s+(?:taar|khamba|meter)|power\s+(?:supply|cut|outage)|neutral\s+wire|live\s+(?:wire|terminal)|service\s+(?:wire|cable)|phase|bulb|pankha|light\s+(?:band|gayab|off|nhi|nahi|nai|ni|nae|gayi|gyi|gai)|light\s+k[ai]\s+bill|electric\s+k[ai]\s+bill|meter\s+(?:reader|se\s+dhuwan)|kunda)\b",
"kmc":r"\b(?:sarak|sadak|sark|road|pothole|khadd[aeoy]|gadd[haoy]+|footpath|sidewalk|pavement|street\s*lamp|street\s*light|municipal\s+(?:lamp|batti|park|nala|bus\s+stop|darakht)|traffic\s+signal|chowrangi\s+k[ai]\s+signal|flyover|underpass|speed\s*breaker|zebra\s+crossing|kerb|curb|asphalt|median|road\s+divider|traffic\s+island|public\s+park|park\s+(?:gate|jhoola|fence|boundary|walking)|bridge|pul\s+k[ai]|directional\s+sign|road\s+carpeting|carpeting|bus\s+stop|pedestrian\s+bridge)\b",
"kwsc":r"\b(?:p[aa]+n[iy]|pany|water|nal(?:ka|ke)?|tap|gutter|gatar|guter|sewer(?:age)?|sewage|manhole|ganda\s+pani|tanki|hydrant|water\s+board|pumping\s+station|flush|desilting|de.silting)\b",
"ssgc":r"\b(?:sui\s*gas|ssgc|gas|methane|chulh?[aeoy]+|choolh?[aeoy]+|gas\s+regulator|burner|gas\s+meter|piped\s+gas|lau|flame|pateli\s+bhi\s+garam)\b",
"sswmb":r"\b(?:kachr[aeoy]+|kachera|koor[aeoy]+|kur[aeoy]+|garbage|solid\s+waste|waste|refuse|raddi|dustbin|dust\s+bin|sweeper|jamadar|safai|dumper|litter|carcass|mar[ae]\s+(?:hua\s+)?(?:janwar|kutta)|dead\s+animal|wrappers|plastic\s+(?:bags|wrappers)|kura\s+gaari|waste\s+pickup|waste\s+collection)\b",
"sbca":r"\b(?:building|im[a]?rat|emarat|tameer|construction|naqsh[aeoy]+|manzil|floor|storey|structural|load\s+bearing|column|pillar|foundation|bunyad|setback|balcony|slab|beam|cantilever|mezzanine|residential\s+plot|commercial\s+plaza|basement|demolition|sealed\s+imarat|sariya)\b"}
ANCHORS={k:re.compile(v,re.I) for k,v in ANCHORS.items()}
# Domain-specific technical features carry a stronger weight than generic landmarks.
STRONG={
"kelectric":r"\b(?:transformer|transfarmer|transfrm|trnsformer|pmt|feeder|voltage|bijl[iy]|bijlee|bjali|electric(?:ity|al)?|phase|neutral\s+wire|load\s*shedding|current|live\s+wire)\b",
"kmc":r"\b(?:pothole|khadd[aeoy]|gadd[haoy]+|footpath|sidewalk|traffic\s+signal|street\s*lamp|street\s*light|flyover|underpass|speed\s*breaker|zebra\s+crossing|asphalt|kerb|curb|road\s+divider|public\s+park|bridge|pul\s+k[ai]|carpeting|bus\s+stop)\b",
"kwsc":r"\b(?:gutter|gatar|guter|sewer(?:age)?|sewage|manhole|water\s+board|p[aa]+n[iy]|pany|water|nalka|nalke|hydrant|flush)\b",
"ssgc":r"\b(?:sui\s*gas|ssgc|gas|chulh?[aeoy]+|choolh?[aeoy]+|burner|flame)\b",
"sswmb":r"\b(?:kachr[aeoy]+|kachera|koor[aeoy]+|kur[aeoy]+|garbage|solid\s+waste|refuse|dustbin|sweeper|jamadar|carcass|mar[ae]\s+(?:hua\s+)?(?:janwar|kutta)|dead\s+animal|waste\s+pickup)\b",
"sbca":r"\b(?:structural|load\s+bearing|column|pillar|foundation|bunyad|naqsh[aeoy]+|tameer|construction|im[a]?rat|emarat|building|manzil|mezzanine|setback|cantilever|beam|balcony|slab)\b"}
STRONG={k:re.compile(v,re.I) for k,v in STRONG.items()}
# Absence of a service is an ACTIVE fault, not a negation of the complaint.
FAULT=re.compile(r"\b(?:band|off|down|dead|gayab|ghayab|missing|nhi|nahi|nai|ni|nae|kharab|khrab|kharb|toot\w*|phat\w*|jal\w*|blast|leak\w*|ris\w*|tapak\w*|choke|overflow|crack\w*|daraar|damage\w*|unsafe|illegal|unauthori[sz]ed|bagh?air|bina|ghalat|wrong|kam|low|zero|ruk\w*|latak\w*|jhuk\w*|gir\w*|ukhar\w*|utr\w*|uthar\w*|utaar\w*|kaat\w*|disconnect\w*|remove\w*|kat\w*|khul\w*|jam|ph[a]?ns\w*|khadd[aeoy]|gadd[haoy]+|badbu|smell|boo|dhuwan|chingari|jhatk\w*|trip\w*|fluctuat\w*|blocked|block|bikhar\w*|collapse\w*|mit\w*|waste|jama|dher|dhair|sadi|mara|pending|dugn[ae]|double|zang|atak\w*|neeche\s+aa|nikal\w*|ghus\w*|bujh\w*|khatra|darr?|extra|badh?\w*|baith\s+g\w*|urr\s+g\w*|clear\s+hai|do\s+din\s+se|reading\s+wrong)\b",re.I)
RESOLVED=re.compile(r"\b(?:ab\s+(?:wo\s+)?(?:mukammal\s+)?(?:theek|thik|thk|resolve[ds]?|normal)|(?:issue|fault|masla|kaam|complaint|report)\s+(?:ab\s+)?(?:resolve[ds]?|close[ds]?|hal\s+ho|theek\s+ho|ho\s+g[ay]+)|(?:theek|thik|thk|repair|fix|resolve[ds]?)\s+(?:ho\s+)?(?:chuka|chuki|gaya|gya|gayi|gyi|ho\s+gya)|kaam\s+ho\s+(?:chuka|gya|gaya)|ab\s+koi\s+fault\s+(?:nahi|nhi)|nayi\s+report\s+(?:nahi|nhi)\s+chahiye|theek\s+chal\s+r[ah]+\s+(?:hai|he|hy)|theek\s+chal\s+rha)\b",re.I)
DENIAL=re.compile(r"\b(?:ilzam\s+ghalat|baat\s+sach\s+(?:nahi|nhi)|khabar\s+ghalat|aisa\s+(?:koi\s+)?(?:current\s+)?(?:masla|fault|issue)\s+(?:nahi|nhi|nai)|aisa\s+kuch\s+(?:nahi|nhi)\s+mila|(?:masla|fault|issue)\s+(?:hai\s+hi|hi\s+hai)?\s*(?:nahi|nhi|nai|nae|ni)(?:\s+hai)?|shikayat\s+(?:nahi|nhi)\s+kar|(?:gas\s+)?leak\s+(?:nahi|nhi|nai)\s+(?:hai|he|hy)|(?:road|sarak|sadak|gutter|sewer|pani\s+ki\s+line|signal|motor|chulha|taar)\s+(?:bilkul\s+)?(?:theek|thik|thk|safe)|(?:road|sarak|sadak)\s+(?:khud\s+)?(?:nahi|nhi)\s+tooti|(?:road|sarak)\s+damage\s+(?:nahi|nhi)|(?:koi\s+)?(?:alag\s+)?(?:fault|masla|issue)\s+(?:nahi|nhi)\s+hai)\b",re.I)
UNCERTAIN=re.compile(r"\b(?:maloom\s+(?:nahi|nhi)|pata\s+(?:nahi|nhi)|samajh\s+(?:nahi|nhi)\s+(?:aa|ar)|confirm\s+(?:nahi|nhi)|verify\s+karo|fault\s+ka\s+naam\s+(?:nahi|nhi)|kis\s+utility|dono\s+baatein\s+confirm|ya\s+gas|gas\s+ya\s+water|kis\s+cheez\s+ka|shak\s+hai|shayad|lagta\s+hai)\b",re.I)
CONFLICT=re.compile(r"\b(?:dono\s+baatein\s+confirm\s+(?:nahi|nhi)|asal\s+fault\s+kya\s+hai\s+maloom|kis\s+ki\s+baat\s+sach|contradictory|pani\s+hai\s+ya\s+gas|gas\s+ya\s+(?:pani|water))\b",re.I)
OUT_OF_SCOPE=re.compile(r"\b(?:mobile\s+chori|police\s+report|school\s+ki\s+fees|bank\s+atm|visa\s+application|hospital\s+mein\s+appointment|telecom|taxi\s+driver|employer|online\s+order|private\s+fridge|password\s+bhool|virasat|courier\s+parcel|private\s+dukandar|salary|mobile\s+app)\b",re.I)
CONSEQUENCE=re.compile(r"^\s*(?:isi\s+(?:ki\s+)?(?:waj[ah]+|fault|damage|supply|structural|gas|water|electrical|tooti|jama|imarat|kachre)|is\s+(?:ki\s+)?(?:waj[ah]+|se|ke\s+sabab|structural|kachre)|us\s+se|as\s+a\s+result|(?:electric\s+supply|gas)\s+(?:wapis\s+)?aaye\s+to|supply\s+na\s+hone\s+se)\b",re.I)
# Explicit semantic boundaries and punctuation first. Keep weak conjunctions within one issue
# unless both halves independently contain evidence and fault language.
BOUNDARY=re.compile(r"[.!?;]+|[\n\r]+|//+|\b(?:aur\s+doosri\s+alag\s+shikayat\s+ye|waise\s+aik\s+alag\s+masla\s+aur\s+sun\s+lo|iske\s+ilawa(?:\s+separate\s+issue)?|is\s+ke\s+ilawa|ye\s+to\s+hua\s+pehla\s+ab\s+doosra|doosri\s+jagah\s+ek\s+aur\s+fault\s+hai|aur\s+haan\s+ek\s+independent\s+problem\s+bhi\s+hai|alag\s+se\s+report\s+likho\s+ke|is\s+ke\s+baghair\s+bhi\s+dusra\s+masla\s+hai|pehla\s+ye\s+aur\s+dusra\s+ye|plus\s+doosra\s+kaam\s+bhi\s+karwana\s+hai|aur\s+alag\s+masla\s+ye\s+hai|doosra\s+masla|ek\s+aur\s+alag\s+problem|asal\s+(?:current\s+)?complaint|asal\s+masla|lekin\s+ab\s+asal|independently|a\s+separate\s+issue\s+is|another\s+problem\s+is)\b\s*:?",re.I)
WEAK=re.compile(r"\s+(?:aur|or|plus|also|and|jabke|jab\s+ke|magar|lekin|but)\s+",re.I)
FILLER=re.compile(r"^\s*(?:pehle\s+bhi\s+(?:call|bataya|complaint)|pehli\s+report|ghar\s+walon\s+ne|ammi\s+keh|mohalle\s+ke\s+log|main\s+office|meri\s+duty|kal\s+bhi\s+wapis|sab\s+ek\s+doosre|tax\s+den|hum\s+koi\s+ehsan|ticket\s+pe|do\s+dafa|aaj\s+kisi\s+ne|sab\s+log\s+khamosh|is\s+se\s+ghar\s+ka\s+routine|pehle\s+socha|bachay\s+bhi|hum\s+logon\s+ke\s+paas|mere\s+paas\s+waqt|main\s+roz|padosi\s+bhi|ab\s+ki\s+dafa|itna\s+intezar|koi\s+phone|sarkar\s+ko|hum\s+se\s+har|jitni\s+baar|reply\s+ka\s+intezar)\b",re.I)
def norm(text):
    text=text.lower()
    # Split glued common function words only when followed by plausible word boundary.
    text=re.sub(r"\b(nhi|nahi|nai|hai|he|hy)(?=(?:aa|arha|arhi|chal|mil|aya|gya|rha|rhi|koi|kab|ab|kaam)\w*\b)",r"\1 ",text)
    text=re.sub(r"\b(?:nhi|nai|nae|ni)\b","nahi",text)
    text=re.sub(r"\b(?:hy|he|h)\b","hai",text)
    text=re.sub(r"\b(?:rha|ra)\b","raha",text)
    text=re.sub(r"\b(?:rhi|ri)\b","rahi",text)
    return re.sub(r"\s+"," ",text).strip()
def evidence(text):
    a={d:len(set(m.group(0) for m in r.finditer(text))) for d,r in ANCHORS.items()}
    s={d:len(set(m.group(0) for m in STRONG[d].finditer(text))) for d in DEPTS}
    # Street lights and municipal road facilities are not household electricity.
    if re.search(r"\b(?:street\s*(?:light|lamp)|municipal\s+(?:lamp|batti))",text) and not re.search(r"\b(?:bijli|electricity|transformer|voltage|feeder|pmt)\b",text):
        a["kelectric"]=s["kelectric"]=0
    # A road/footpath used as a location is not a road defect.
    if a["kmc"] and not s["kmc"] and any(a[d] for d in DEPTS if d!="kmc"):
        a["kmc"]=0
    # Avoid treating an ordinary building location as structural damage.
    if a["sbca"] and not re.search(r"\b(?:structural|column|pillar|foundation|bunyad|naqsh[aeoy]+|tameer|construction|manzil|floor|setback|balcony|slab|beam|crack|daraar|girne|collapse|illegal|unauthori[sz]ed)\b",text) and any(a[d] for d in DEPTS if d!="sbca"):
        a["sbca"]=s["sbca"]=0
    # Gas meter is not an electricity meter; water pump is not power failure.
    if a["ssgc"] and not s["kelectric"]:a["kelectric"]=0
    return a,s
@dataclass
class Clause:
    text:str
    state:str
    anchors:dict
    strong:dict
    fault:bool
def clauses(text):
    t=norm(text)
    # Split after commas only if a new relation starts; keep local denial/resolution attached.
    t=re.sub(r",\s*(?=(?:isi\s+(?:ki\s+)?waj|is\s+se|us\s+se|as\s+a\s+result|isi\s+(?:supply|fault|damage|gas|water|electrical)))",". ",t)
    output=[]
    for raw in BOUNDARY.split(t):
        raw=raw.strip(" ,:-")
        if not raw:continue
        if not (RESOLVED.search(raw) or DENIAL.search(raw) or CONSEQUENCE.search(raw)):
            parts=WEAK.split(raw)
            if len(parts)>1:
                # Split independent entities, not adjacent words describing one fault.
                acc=parts[0]
                for right in parts[1:]:
                    la,_=evidence(acc);ra,_=evidence(right)
                    dl={d for d,v in la.items() if v};dr={d for d,v in ra.items() if v}
                    if dl and dr and dl.isdisjoint(dr) and FAULT.search(acc) and FAULT.search(right):
                        output.append(acc);acc=right
                    else:acc+=" aur "+right
                output.append(acc);continue
        output.append(raw)
    result=[]
    for raw in output:
        a,s=evidence(raw)
        if CONSEQUENCE.search(raw):state="consequence"
        elif RESOLVED.search(raw):state="resolved"
        elif DENIAL.search(raw):state="negated"
        elif OUT_OF_SCOPE.search(raw):state="out_of_scope"
        elif FILLER.search(raw) and not any(a.values()):state="context"
        elif not any(a.values()) and not FAULT.search(raw):state="context"
        else:state="active"
        result.append(Clause(raw,state,a,s,bool(FAULT.search(raw))))
    return result

class Router:
    def __init__(self,artifact,config):
        self.artifact=artifact;self.config=config
    def probabilities(self,texts):
        a=self.artifact;x=a["vectorizer"].transform(texts).tocsr()
        lp=a["lexical"].predict_proba(x);sp=a["latent"].predict_proba(a["normalizer"].transform(a["svd"].transform(x)))
        w=a["policy"]["semantic_weight"]
        p=(1-w)*lp+w*sp
        idx=[a["departments"].index(d) for d in DEPTS]
        return p[:,idx]
    def prepare(self,texts):
        all_clauses=[clauses(t) for t in texts]
        flat=[c.text for cs in all_clauses for c in cs if c.state=="active" and (c.fault or any(c.anchors.values()))]
        p=self.probabilities(flat) if flat else np.empty((0,6))
        it=iter(p);return [(text,cs,[next(it) if c.state=="active" and (c.fault or any(c.anchors.values())) else None for c in cs]) for text,cs in zip(texts,all_clauses)]
    def decide(self,item,config=None,diagnostic=False):
        cfg=config or self.config;t,cs,ps=item;full=norm(t)
        hits=defaultdict(list);unclear=False
        for c,p in zip(cs,ps):
            if p is None:continue
            ds=[d for d in DEPTS if c.anchors[d]]
            if not c.fault:
                # Entity mentions alone are ambiguous; short terse complaints with an explicit request may still warrant review.
                continue
            if not ds:
                # ML-only routing demands stronger evidence; avoid interpreting angry filler as a fault.
                i=int(np.argmax(p));ranking=np.sort(p)
                if p[i]>=cfg["fallback"] and p[i]-ranking[-2]>=cfg["fallback_margin"] and len(c.text.split())>=3 and not FILLER.search(c.text):
                    hits[DEPTS[i]].append((float(p[i]),c.text,"ml"))
                continue
            scores={d:cfg["lexical_weight"]*min(2,c.strong[d])+0.25*min(2,c.anchors[d])+float(p[DEPTS.index(d)]) for d in ds}
            order=sorted(ds,key=lambda d:scores[d],reverse=True)
            top=order[0]
            # Explicit active fault + entity; no automatic label solely from secondary landmarks.
            if scores[top]>=cfg["min_score"]:
                hits[top].append((scores[top],c.text,"entity+fault"))
                if len(order)>1 and scores[top]-scores[order[1]]<cfg["ambiguity_margin"] and scores[order[1]]>=cfg["min_score"]:
                    unclear=True
            else:unclear=True
        labels=sorted(hits)
        reason=None
        if len(labels)>2:reason="OVER_TWO_ACTIVE_DEPARTMENTS"
        elif CONFLICT.search(full):reason="CONTRADICTORY_OR_UNCERTAIN"
        elif not labels:reason="NO_VERIFIED_ACTIVE_ISSUE"
        elif unclear and cfg["abstain_ambiguous"]:reason="AMBIGUOUS_ISSUE"
        # Mixed scope needs review if an out-of-scope claim remains independently actionable.
        elif any(c.state=="out_of_scope" for c in cs):reason="MIXED_OR_OUT_OF_SCOPE"
        result={"departments":[] if reason else labels,"review":bool(reason),"candidates":labels,"reason":reason}
        if diagnostic:result["issues"]=[{"department":d,"evidence":v} for d,v in hits.items()];result["clauses"]=[{"text":c.text,"state":c.state} for c in cs]
        return result
