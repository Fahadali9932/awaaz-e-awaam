"""Generate evidence only from static synthetic examples."""
import json,sys,hashlib
from pathlib import Path
from automata import *
out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
assert enumerate_language(FST)==dict(LEXICON)
assert enumerate_language(DFA)=={k:"" for k in LEXICON}
for name,m in (("fst_before",RAW),("fst_minimised",FST),("dfa_before",RAW_DFA),("dfa_minimised",DFA)):
    (out/(name+".dot")).write_text(dot(m,name),encoding="utf-8")
    (out/(name+".json")).write_text(json.dumps({"initial":m.initial,"start":m.start,"states":[{"final":s.final,"arcs":s.arcs} for s in m.states]},indent=2),encoding="utf-8")
summary={"lexicon_entries":len(LEXICON),"fst_before":stats(RAW),"fst_minimised":stats(FST),"dfa_before":stats(RAW_DFA),"dfa_minimised":stats(DFA),"dfa_implicit_sink":1,"equivalence":"exhaustive accepted finite language including outputs","lexicon_sha256":hashlib.sha256(json.dumps(dict(LEXICON),sort_keys=True).encode()).hexdigest(),"examples":[{"input":x,"output":normalize(x)} for x in ("bejli nhi aa rhi","paani ki gutr band","gaas ka prshr","rood khrab","kachrah ka dastbin","bldng ki chath","bijlinahi aarahi iswajah se motar bnd hy")],"security_scope":"offline pure function; no production network or database access; not an HTML sanitizer or PII redactor","deployment":False}
(out/"summary.json").write_text(json.dumps(summary,indent=2))
print("PHASE_A_EVIDENCE",json.dumps(summary),flush=True)
