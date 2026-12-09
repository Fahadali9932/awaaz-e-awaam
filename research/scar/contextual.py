"""Bounded shallow parser for SCAR research. Not a complete Urdu grammar."""
import re
from dataclasses import replace
from .contracts import *
from .ontology import CONCEPTS, compatible

# Longest match wins on overlapping entity spans; exact ambiguous aliases retain candidates.
ALIASES={}
for c in CONCEPTS.values():
    for a in c.aliases: ALIASES.setdefault(a,set()).add(c.id)
ALIASES.update({"bijli ke meter":{"E04"},"gas ke meter":{"G03"},"pani ke meter":{"W08"},
"bijli ke bill":{"E06"},"gas ke bill":{"G06"},"pani ke bill":{"W08"},
"gali ki streetlight":{"M02"},"public streetlight":{"M02"},"public dustbin":{"S03"},
"kachra uthane wali gari":{"S02"},"load bearing deewar":{"B01"},"load bearing pillar":{"B07"},
"building ki buniyad":{"B03"},"gas ki main line":{"G02"},"pani ki main line":{"W02"}})
ENTITY_RE=re.compile(r"\b(?:"+"|".join(re.escape(a) for a in sorted(ALIASES,key=lambda a:(-len(a),a)))+r")\b")
# Predicates retain polarity: absence of normal service is different from absence of fault.
PATTERNS=(
("F01",r"\b(?:nahi\s+(?:aa\s+rah[ai e]+|aaya|aayi|aata|aati|mil\s+rah[ai e]+|milti|milta|mil)|band(?:\s+par[ai])?|ghayab|supply\s+ruk\s+gayi|supply\s+ruk\s+gaya|kati\s+hui)\b"),
("F02",r"\b(?:bohot\s+kam|kamzor|halki|low\s+voltage|dheema|boond\s+boond|kam)\b"),
("F03",r"\b(?:kabhi|baar\s+baar|bar\s+bar|ruk\s+ruk|fluctuat\w*|intermittent|unstable)\b"),
("F04",r"\b(?:toot\w*|phat\w*|jal\s+gay[ai]|damage\w*|ukhar\w*|zang|surakh|bikhar\s+rah[ai])\b"),
("F05",r"\b(?:leak\w*|tapak\w*|gas\s+nikal\w*|tel\s+beh\w*|oil\s+nikal\w*)\b"),
("F06",r"\b(?:jam|block\w*|atak\w*|rukawat|band\s+para|phans\w*)\b"),
("F07",r"\b(?:overflow\w*|bhar\s+gay[ai]|bahar\s+nikal\w*|ubal\w*)\b"),
("F08",r"\b(?:ganda|gandi|maila|badbudar|kala\s+pani|peela|saaf\s+nahi)\b"),
("F09",r"\b(?:dhakkan\s+nahi|cover\s+nahi|ghayab|missing|chori\s+ho\s+gay[ai])\b"),
("F10",r"\b(?:ghalat\s+(?:bill|charges|units)|bill\s+ghalat|extra\s+(?:units|charges)|double\s+bill\w*|zyada\s+bill)\b"),
("F11",r"\b(?:reading\s+ghalat|ghalat\s+reading|reading\s+atak\w*)\b"),
("F12",r"\b(?:nahi\s+aay[ai]|nahi\s+uthaya|nahi\s+uth\w*|nahi\s+hui|nahi\s+hua|nahi\s+ki|nahi\s+aat[ai])\b"),
("F13",r"\b(?:illegal|unauthorized|baghair\s+(?:ijazat|permission)|bina\s+(?:ijazat|approval)|ijazat\s+nahi)\b"),
("F14",r"\b(?:chingari\w*|spark\w*|live\s+taar|dhuwan|nangi\s+taar|girne\s+wal[ai]|khatra|collapse|aag)\b"),
("F15",r"\b(?:jama|dher|pahaar|barhta\s+ja\s+raha)\b"),
("F16",r"\b(?:darar\w*|jhuk\w*|dhans\w*|kamzor|tedhi|beth\s+rahi|girne\s+wal[ai])\b"),
("F17",r"\b(?:kharab|malfunction|kaam\s+nahi\s+kar\w*|nahi\s+jal\w*|display\s+band|screen\s+band|fuse|nahi\s+chal\w*|band)\b"),
("F18",r"\b(?:connection\s+kaat|connection\s+kata|disconnect\w*|kati\s+hui)\b"),
("F19",r"\b(?:khod\w*.*?chor|khudai.*?adhoor\w*|bahal\s+nahi|road.*?nahi\s+ban\w*)\b"),
("F20",r"\b(?:bohot\s+zyada|voltage\s+zyada|pressure\s+zyada)\b"),
("F21",r"\b(?:pending|deri|delay|ab\s+tak\s+nahi\s+aay[ai])\b"),
("F22",r"\b(?:naqshay\s+ke\s+khilaf|approved\s+(?:plan|design).*?(?:khilaf|match\s+nahi)|ghalat\s+tabdeeli)\b"),
("F23",r"\b(?:badbu|makhiyan|nuisance)\b"),
("F24",r"\b(?:adhoor\w*|bikher\w*|gir\s+raha|jalana|mukammal\s+nahi)\b"),
)
FAULT_RE=tuple((f,re.compile(p)) for f,p in PATTERNS)
PRIVATE=re.compile(r"\b(?:private|lpg|cylinder|fridge|compressor|mobile|laptop|washing machine|bulb|burner|ups|apni motor)\b")
DENIED=re.compile(r"\b(?:koi\s+masla\s+nahi|masla\s+nahi|issue\s+nahi|(?:band|kharab|ganda|kam|leak)\s+nahi)\b")
NORMAL=re.compile(r"\b(?:theek|normal|saaf)\s+(?:ha|hai|hain|chal\s+rah\w*)\b")
RESOLVED=re.compile(r"\b(?:ab|aaj)\s+(?:(?:theek|aa|aay\w*|chal)\b)|\btheek\s+ho\s+gay\w*\b")
HYPOTHETICAL=re.compile(r"\b(?:agar|kaash)\b")
SUSPECT=re.compile(r"\b(?:shayad|lagta|pata\s+nahi|suna|kisi\s+ne\s+bataya|afwah)\b")
THIRD=re.compile(r"\b(?:suna|kisi\s+ne\s+bataya|kehta|kehti)\b")
SAFETY=re.compile(r"\b(?:gas\s+leak\w*|gas\s+ki\s+boo|live\s+taar|chingari\w*|spark\w*|girne\s+wal[ai]|collapse|dhuwan)\b")
BOUNDARY=re.compile(r"\s*(?:[.!?;,]+|\b(?:lekin|magar|balkay|parantu|phir|ab|aur|or|ya|kyunke|kyunki|wajah se)\b)\s*")

def _render(lex):
    parts=[]; origins=[]
    for t in lex.tokens:
        if parts: parts.append(" "); origins.append(None)
        parts.append(t.canonical); origins.extend([t.span]*len(t.canonical))
    return "".join(parts),origins

def parse(lex):
    text,origins=_render(lex)
    def span(a,b):
        ss=[x for x in origins[a:b] if x is not None]
        return Span(min(s.start for s in ss),max(s.end for s in ss)) if ss else None
    clauses=[]; pos=0; marker=""
    for m in BOUNDARY.finditer(text):
        if text[pos:m.start()].strip(): clauses.append((pos,m.start(),marker))
        marker=m.group().strip(); pos=m.end()
    if text[pos:].strip(): clauses.append((pos,len(text),marker))
    frames=[]; relations=[]; prev_ids=[]; prior_concepts=(); unresolved=False; pending=None
    for a,b,marker in clauses:
        clause=text[a:b]; sp=span(a,b)
        if sp is None: continue
        entities=list(ENTITY_RE.finditer(clause))
        raw_faults=[(fid,m) for fid,p in FAULT_RE for m in p.finditer(clause)]
        denied=bool(DENIED.search(clause)); normal=bool(NORMAL.search(clause))
        hypothetical=bool(HYPOTHETICAL.search(clause))
        suspected=bool(SUSPECT.search(clause))
        third=bool(THIRD.search(clause))
        safety=bool(SAFETY.search(clause)) or ("gas" in clause and any(f=="F05" for f,_ in raw_faults))
        resolved=bool(RESOLVED.search(clause)) or marker=="ab" and (normal or bool(re.search(r"\b(?:aa\s+gay[ai]|aa\s+rah[ai]|chal\s+rah[ai])\b",clause)) and not re.search(r"\bnahi\b",clause))
        # "ab" is removed as a boundary; preserve its temporal meaning.
        if resolved and not entities and prior_concepts:
            # Only resolve the previous issue, not every fault of this department.
            if frames and frames[-1].concepts==prior_concepts:
                frames[-1]=replace(frames[-1],time=TimeState.RESOLVED,evidence=frames[-1].evidence+(sp,))
            continue
        if not entities and (raw_faults or denied or normal) and prior_concepts and re.search(r"\b(?:iska|uska|uski|woh|us\s+mein)\b",clause):
            pairs=[(prior_concepts,raw_faults)]
        else:
            pairs=[]
            for i,e in enumerate(entities):
                stop=entities[i+1].start() if i+1<len(entities) else len(clause)
                # Bind local predicates; preposed predicates only for first entity.
                lo=0 if i==0 else e.start()
                local=[(fid,m) for fid,m in raw_faults if lo<=m.start()<stop]
                ids=tuple(sorted(ALIASES[e.group()]))
                # Disambiguate conventional supply idiom; never globally rewrite "light".
                if e.group()=="light" and re.search(r"\b(?:nahi\s+aa|aa\s+nahi|band)\b",clause) and not re.search(r"\b(?:street|public|gali\s+ki)\b",clause):
                    ids=("E01",)
                if e.group()=="gas" and "pressure" in clause: ids=("G04",)
                if e.group()=="pani" and "pressure" in clause: ids=("W04",)
                pairs.append((ids,local))
            # Coordinated subjects with an omitted first predicate: "pani aur gas band".
            if pending and marker in ("aur","or","ya") and raw_faults:
                prior_ids, prior_span=pending
                shared=tuple(sorted({f for f,_ in raw_faults if any(compatible(cid,f) for cid in prior_ids)}))
                if shared:
                    fid=f"i{len(frames)}"
                    frames.append(FaultFrame(fid,prior_ids,shared,Assertion.AFFIRMED,TimeState.CURRENT,Certainty.REPORTED if len(prior_ids)==1 else Certainty.UNRESOLVED,CONCEPTS[prior_ids[0]].ownership if len(prior_ids)==1 else Ownership.UNKNOWN,(prior_span,sp),rules=("shared-predicate",)))
                    prev_ids=[fid]
                else: unresolved=True
            pending=None
        if not pairs:
            if raw_faults or safety: unresolved=True
            if safety:
                frames.append(FaultFrame(f"i{len(frames)}",(),(),Assertion.AFFIRMED,TimeState.UNKNOWN,Certainty.SUSPECTED,Ownership.UNKNOWN,(sp,),safety=True))
            continue
        ids_this=[]
        for ids,local in pairs:
            fs=tuple(sorted({f for f,_ in local if any(compatible(cid,f) for cid in ids)}))
            if not fs and not denied and not normal and not safety:
                # Elliptical "pani nahi" / "gas nahi" is an absence-of-supply expression.
                if re.search(r"\bnahi\s*(?:ha|hai)?\s*$",clause) and any(cid in ("E01","W01","G01") for cid in ids):
                    fs=("F01",)
                else:
                    pending=(ids,sp)
                    continue
            if fs:
                ids=tuple(cid for cid in ids if any(compatible(cid,f) for f in fs))
            if not ids: unresolved=True; continue
            # A denial/normal statement without a distinct positive fault is nonactionable.
            assertion=Assertion.CONDITIONAL if hypothetical else Assertion.DENIED if denied or (normal and not fs) else Assertion.AFFIRMED
            if normal and fs and not re.search(r"\b(?:magar|lekin)\b",clause): assertion=Assertion.CONFLICTING
            time=TimeState.RESOLVED if resolved else TimeState.RECURRING if "F03" in fs else TimeState.HISTORICAL if re.search(r"\b(?:tha|thi|thay)\b",clause) and not re.search(r"\b(?:se|abhi|tak)\b",clause) else TimeState.CURRENT
            certainty=Certainty.SUSPECTED if suspected or third else Certainty.UNRESOLVED if len({CONCEPTS[x].department for x in ids})>1 else Certainty.REPORTED
            own=Ownership.PRIVATE if PRIVATE.search(clause) else CONCEPTS[ids[0]].ownership if len(ids)==1 else Ownership.UNKNOWN
            # Ambiguous domestic motor cannot be assumed utility-owned.
            if "motor" in clause and not re.search(r"\b(?:public|sarkari|utility)\b",clause): own=Ownership.UNKNOWN; certainty=Certainty.UNRESOLVED
            if "F02" in fs and "F01" in fs and re.search(r"\b(?:kam|halki)\b",clause): fs=tuple(f for f in fs if f!="F01")
            fid=f"i{len(frames)}"
            frames.append(FaultFrame(fid,ids,fs,assertion,time,certainty,own,(sp,),claim_source=ClaimSource.THIRD_PARTY if third else ClaimSource.CITIZEN,safety=safety,rules=("SCAR-CX-shallow",)))
            ids_this.append(fid); prior_concepts=ids
        if prev_ids and ids_this and marker in ("aur","or","ya","kyunke","kyunki","wajah se","lekin","magar","balkay"):
            kind=Relation.OR if marker=="ya" else Relation.CAUSE if marker in ("kyunke","kyunki","wajah se") else Relation.CONTRAST if marker in ("lekin","magar","balkay") else Relation.AND
            relations.append(IssueRelation(prev_ids[-1],ids_this[0],kind,(sp,)))
        if ids_this: prev_ids=ids_this
    return SemanticResult(tuple(frames),tuple(relations),unresolved or pending is not None or not bool(frames))
