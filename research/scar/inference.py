"""One-pass source-grounded implicit hypotheses. No recursive evidence inflation."""
import re
from dataclasses import dataclass
from .contracts import *
from .ontology import CONCEPTS, compatible
from .lexical import canonical_text

@dataclass(frozen=True)
class Rule:
    id: str
    concept: str
    fault: str
    required: tuple[str,...]
    excluded: str = ""
    safety: bool = False

# Each required regex is a compositional predicate, not a full sentence.
# These seed recognizers implement a bounded subset of Roman Urdu grammar.
RULES=(
Rule("I-E01","E01","F01",(r"pankh|fridge|appliance",r"band|ruk",r"ek sath|sab ghar|mohall"),r"apni wiring|sirf ek"),
Rule("I-E02","E05","F03",(r"light|bulb",r"dim|bright|halki|tez",r"baar baar|kabhi|sab ghar"),r"sirf ek bulb"),
Rule("I-E03","E01","F01",(r"paros|mohall|sab ghar",r"bijli|current|light",r"band|nahi aa|ruk"),r"private wiring"),
Rule("I-E04","E01","F03",(r"bijli|current|supply",r"band|ruk|chali",r"baar baar|kabhi|phir"),r"sirf ek appliance"),
Rule("I-E05","E03","F14",(r"khamba|taar|feeder",r"chingari|spark|dhuwan|live"),r"private|appliance",True),
Rule("I-E06","E06","F10",(r"bijli|electric",r"bill|units",r"ghalat|extra|double"),r"municipal tax"),
Rule("I-M01","M01","F04",(r"sarak|road|gali",r"gadd|depression|dhans",r"gari|gaari|vehicle"),r"suspension kharab"),
Rule("I-M02","M03","F04",(r"footpath|paidal rasta|walkway",r"toot|damage|ukhar"),r"private"),
Rule("I-M03","M02","F17",(r"streetlight|public lamp|gali ki batti|gali ki light",r"nahi jal|band|andher"),r"sab gharon ki bijli band"),
Rule("I-M04","M06","F06",(r"barish|barsati",r"nala|storm drain",r"band|jam|block"),r"sewer|gas line"),
Rule("I-M05","M07","F19",(r"sarak|road|gali",r"khod|cutting|excavation",r"chor|nahi ban|bahal nahi"),r"private road"),
Rule("I-M06","M04","F04",(r"pul|bridge|flyover",r"toot|damage|ukhar"),r"private"),
Rule("I-W01","W01","F01",(r"nal|tap",r"hawa|sookh|pani nahi",r"paros|sab ghar|sab nal|mohall"),r"private pump|valve band"),
Rule("I-W02","W04","F02",(r"pani|nal",r"boond|dheema|halki|kam",r"sab|poori gali|mohall"),r"sirf ek nal"),
Rule("I-W03","W03","F07",(r"gutter|manhole|sewer",r"ganda|kala|sewage",r"bahar|ubal|overflow"),r"barsati nala"),
Rule("I-W04","W02","F05",(r"water pipeline|pani ki line|pani ki main",r"beh|leak|tapak"),r"private"),
Rule("I-W05","W05","F08",(r"pani|water",r"nal|supply",r"peela|kala|maila|ganda|badbudar"),r"private tanki"),
Rule("I-W06","W03","F06",(r"public sewer|gali ka gutter|sewer line",r"jam|band|block|ruk"),r"private"),
Rule("I-G01","G01","F01",(r"sui gas|natural gas|piped gas",r"chulha|chulhay|burner",r"nahi jal|band",r"sab|mohall|paros"),r"lpg|cylinder|sirf ek"),
Rule("I-G02","G04","F02",(r"sui gas|natural gas|piped gas",r"aag|flame|burner",r"halki|kamzor",r"sab|multiple|ghar"),r"lpg|cylinder|sirf ek"),
Rule("I-G03","G01","F03",(r"gas",r"ruk|band|kam",r"roz|kabhi|baar baar"),r"lpg|cylinder"),
Rule("I-G04","G02","F05",(r"gas ki line|gas pipeline|sui gas",r"boo|leak|hiss|gas nikal"),r"lpg|cylinder",True),
Rule("I-G05","G01","F01",(r"gas",r"band|nahi aa|ruk",r"paros|mohall|sab ghar"),r"lpg|cylinder"),
Rule("I-G06","G06","F10",(r"gas",r"bill|units",r"ghalat|extra|double"),r"lpg"),
Rule("I-S01","S01","F15",(r"kachra|koora|solid waste",r"jama|dher|para",r"gali|public|sarak"),r"private"),
Rule("I-S02","S02","F12",(r"kachra|koora|safai",r"gari|collection|wala",r"nahi aa|nahi uth|band"),r"private"),
Rule("I-S03","S03","F07",(r"dustbin|waste container|kachray ka daba",r"bhar|overflow|bahar"),r"private"),
Rule("I-S04","S07","F23",(r"kachra|kachray|koora",r"dher|jama",r"badbu|makhiyan"),r"gas ki boo|sewer ki badbu"),
Rule("I-S05","S05","F13",(r"kachra|koora",r"phenk|dump",r"public|gali|sarak|illegal"),r"authorized"),
Rule("I-S06","S04","F12",(r"jharoo|safai|sweeping",r"nahi aa|nahi lagi|nahi hui|band",r"gali|public|sarak"),r"private"),
Rule("I-B01","B01","F16",(r"imarat|building|load bearing",r"deewar|dhacha|sutoon|pillar",r"jhuk|tedh|hil|kamzor"),r"paint"),
Rule("I-B02","B03","F16",(r"pillar|sutoon|buniyad|structural",r"darar",r"gehri|barh|jhuk"),r"plaster|paint"),
Rule("I-B03","B06","F13",(r"extra floor|extra manzil|zyada floor",r"baghair ijazat|bina approval|illegal|naqshay se"),r"authorized"),
Rule("I-B04","B07","F14",(r"load bearing|supporting|structural",r"pillar|sutoon|deewar|support",r"hata|tor|kaat"),r"nonstructural",True),
Rule("I-B05","B04","F14",(r"slab|chhat|lintel",r"building|imarat|structural|concrete",r"girne|collapse|latak"),r"paint",True),
Rule("I-B06","B05","F22",(r"approved|manzoor|naqsha",r"tameer|building|construction",r"khilaf|match nahi|mukhtalif"),r"",False),
)

def infer(lex, semantic):
    # Deliberately conservative: no cross-clause inference when denial, alternatives,
    # temporal resolution, hypothetical/causal language or uncertainty is present.
    text=canonical_text(lex)
    if not lex.tokens or re.search(r"\b(?:lekin|magar|ya|agar|shayad|pata nahi|pehle|ab theek|koi masla nahi|theek ho|kyunke|wajah se|suna)\b",text):
        return semantic
    # Existing explicit supported frames take precedence, preventing duplicate evidence.
    if any(f.actionable for f in semantic.issues): return semantic
    if any(f.assertion is not Assertion.AFFIRMED or f.time is TimeState.RESOLVED for f in semantic.issues): return semantic
    matches=[]
    for r in RULES:
        if compatible(r.concept,r.fault) and all(re.search(p,text) for p in r.required) and not (r.excluded and re.search(r.excluded,text)):
            matches.append(r)
    if not matches: return semantic
    evidence=(Span(lex.tokens[0].span.start,lex.tokens[-1].span.end),)
    departments={CONCEPTS[r.concept].department for r in matches}
    additions=[]
    seen=set()
    for r in matches:
        key=(r.concept,r.fault)
        if key in seen: continue
        seen.add(key)
        additions.append(FaultFrame(f"ir-{len(additions)}",(r.concept,),(r.fault,),Assertion.AFFIRMED,TimeState.CURRENT,
            Certainty.INFERRED if len(departments)==1 else Certainty.UNRESOLVED,CONCEPTS[r.concept].ownership,evidence,safety=r.safety,rules=(r.id,)))
    return SemanticResult(semantic.issues+tuple(additions),semantic.relations,semantic.incomplete or len(departments)>1)
