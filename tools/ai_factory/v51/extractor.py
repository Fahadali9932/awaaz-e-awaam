"""Initial deterministic trace-producing extractor for Phase A.
Conservative prototype; not a trained replacement for V50."""
import re
from contracts import Graph,Issue,State,Relation,route
# Longest expressions win; generic ambiguous terms intentionally excluded.
ENTITIES={
"kelectric":r"\b(?:transformer|transfarmer|pmt|feeder|bijli(?:\s+ka\s+meter)?|electric(?:ity)?\s+(?:meter|supply|pole|cable|bill)|ke\s+(?:meter|bill))\b",
"kwsc":r"\b(?:gutter|gatar|gutter|sewer(?:age)?|sewage|manhole|nalka|nalke|water\s+(?:main|meter|supply|board|pipe|bill)|pani\s+(?:ki\s+(?:pipe|pipeline|supply|line)|ka\s+(?:meter|bill|valve)))\b",
"ssgc":r"\b(?:sui\s+gas|gas(?:\s+(?:meter|pipe|pipeline|regulator|valve|supply|bill))?|ssgc)\b",
"sswmb":r"\b(?:kachra|kachray|kachre|kachera|kura|garbage|solid\s+waste|dustbin|sweeper|jamadar|mara\s+hua\s+janwar)\b",
"kmc":r"\b(?:sarak|sadak|road|footpath|traffic\s+signal|street\s+(?:lamp|light)|flyover|underpass|public\s+park|municipal\s+park|public\s+bridge)\b",
"sbca":r"\b(?:imarat|emarat|building|load\s+bearing\s+(?:wall|column|beam)|structural\s+(?:column|beam|slab)|unauthorized\s+construction|approved\s+naqshay)\b"}
RX={d:re.compile(p,re.I) for d,p in ENTITIES.items()}
FAULT=re.compile(r"\b(?:jal\w*|phat\w*|toot\w*|tut\w*|chok\w*|jam\w*|leak\w*|band|kharab|masla|issue|fault|daraar|crack\w*|gir\w*|latak\w*|overflow|jama|badbu|zang|disconnect\w*|trip\w*|pressure\s+kam|voltage\s+kam|(?:nahi|nhi|nai)\s+(?:aa|chal|mil|jal|uth|hat)\w*|(?:nahi|nhi|nai)\s+(?:hai|h|he)|(?:aa|chal|mil)\s+(?:nahi|nhi|nai)|bina\s+(?:approval|ijazat|permission)|repair|theek)\b",re.I)
# "bijli nahi aa rahi" is an active outage, not a denied fault.
DENIED=re.compile(r"\b(?:afwah|tardeed|ilzam\s+ghalat|dawa\s+ghalat|(?:jal\w*|phat\w*|toot\w*|leak\w*|kharab|band|masla|issue|fault)\s+(?:nahi|nhi|nai)\s*(?:hai|h|he|hua|howa|tha|kar\s+raha)?|(?:nahi|nhi|nai)\s+(?:jala|phata|toota|hua))\b",re.I)
FIXED=re.compile(r"\b(?:ab\s+(?:(?:yeh|ye|woh|wo|uska|iska)\s+)?(?:theek|sahi|normal|hal|resolve\w*)|repair\s+(?:ho\s+)?(?:gai|gyi|gayi|chuki|mukammal|complete)|(?:masla|issue|fault)\s+(?:ab\s+)?(?:khatam|hal\s+ho\s+gaya)|kaam\s+(?:nipat\w*|mukammal))\b",re.I)
HIST=re.compile(r"\b(?:pehle|purana|purani|pichlay|pichle|guzishta|guzri|last\s+ticket|tha|thi|thay)\b",re.I)
CONSEQUENCE=re.compile(r"\b(?:jis\s*ki\s+waj[ah]+|jis\s*ke\s+sabab|is\s*ki\s+waj[ah]+|isi\s+ki\s+waj[ah]+|isi\s+ki\s+waja|us\s+ki\s+waja|usi\s+ki\s+waja|is\s+ka\s+nateeja|isi\s+ke\s+sabab|because\s+of|due\s+to)\b",re.I)
CONFLICT=re.compile(r"\b(?:mutazad|dono\s+(?:dawon|bayan|reports?)\s+ki\s+tasdeeq\s+nahi|asal\s+(?:masla|fault)\s+maloom\s+nahi|kis\s+ki\s+baat\s+sach\s+hai\s+pata\s+nahi)\b",re.I)
OUT=re.compile(r"\b(?:passport|visa\s+application|private\s+(?:doctor|school|insurance|workshop)|bank\s+(?:account|card)|courier|driving\s+licence)\b",re.I)
BOUNDARY=re.compile(r"[.;!?\n]+|\s+(?:lekin|magar|jabke|but|aur|or|and)\s+|(?="+CONSEQUENCE.pattern+r")",re.I)
def entities(s):
    hits=[(m.start(),m.end(),d,m.group()) for d,r in RX.items() for m in r.finditer(s)]
    selected=[]
    for h in sorted(hits,key=lambda x:(-(x[1]-x[0]),x[0],x[2])):
        if not any(max(h[0],x[0])<min(h[1],x[1]) for x in selected):selected.append(h)
    return sorted(selected)
def segments(text):
    # Retain original offsets and only split conjunctions before distinct evidence.
    p=0
    for m in BOUNDARY.finditer(text):
        if m.start()<=p:continue
        left=text[p:m.start()];right=text[m.end():]
        marker=m.group().strip().lower()
        # "pehle tha aur ab theek hai" remains one issue.
        if marker in ("aur","or","and","lekin","magar","jabke","but") and not entities(right[:100]):continue
        if marker in ("aur","or","and") and not entities(left) and not CONSEQUENCE.search(left):continue
        yield p,m.start();p=m.end()
    if p<len(text):yield p,len(text)
def extract(text,version="v51-phase-a"):
    issues=[];root=None
    for a,b in segments(text):
        while a<b and text[a].isspace():a+=1
        while b>a and text[b-1].isspace():b-=1
        if a==b:continue
        s=text[a:b];hits=entities(s);ds={h[2] for h in hits};f=FAULT.search(s)
        ent=hits[0][3] if hits else None;dept=next(iter(ds)) if len(ds)==1 else None
        relation=Relation.ROOT if root is None else Relation.INDEPENDENT
        parent=None;confidence=.9;evidence=[]
        if CONFLICT.search(s):state=State.UNCERTAIN;relation=Relation.CONFLICT;evidence.append("conflict")
        elif OUT.search(s):state=State.OUT_OF_SCOPE;evidence.append("out_of_scope")
        elif CONSEQUENCE.search(s):state=State.CONSEQUENCE;relation=Relation.CONSEQUENCE;parent=root;evidence.append("causal_marker")
        elif hits and FIXED.search(s):state=State.RESOLVED;relation=Relation.HISTORICAL;evidence.append("resolution_marker")
        elif hits and DENIED.search(s):state=State.NEGATED;relation=Relation.HISTORICAL;evidence.append("denial_marker")
        elif len(ds)>1:state=State.UNCERTAIN;evidence.append("multiple_entities_in_unsplit_span")
        elif hits and f and HIST.search(s) and not re.search(r"\b(?:ab|aaj|abhi|se)\b",s,re.I):state=State.UNCERTAIN;evidence.append("historical_without_current_status")
        elif hits and f:state=State.ACTIVE;evidence.extend(("entity_match","fault_match"))
        elif hits:state=State.UNCERTAIN;evidence.append("entity_without_fault")
        else:continue
        issue=Issue(f"i{len(issues)}",a,b,s,dept,state,relation,ent,f.group() if f else None,parent,confidence,tuple(evidence))
        issues.append(issue)
        if root is None and state==State.ACTIVE:root=issue.id
    return Graph(text,tuple(issues),version)
def predict(text,version="v51-phase-a"):
    graph=extract(text,version);return graph,route(graph)
