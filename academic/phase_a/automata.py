"""Phase A: deterministic Roman-Urdu subsequential FST and minimal DFA.
Offline academic component, no dependency, network, persistence or production mutation.
"""
from dataclasses import dataclass
from types import MappingProxyType
from collections import deque
import re
import unicodedata

# Conservative spelling equivalents, not general synonym substitution.
# Ambiguous short forms, nouns with distinct meanings and English words excluded.
GROUPS = {
    "bijli":"bejli bigli bijlee bjli bijlli",
    "transformer":"tranforma transfarmer transformr trasformer transfomer trnsfrmr transfarer transfamer",
    "taar":"tar",
    "current":"curnt crnt karant karent",
    "khamba":"khumba khambah",
    "sparking":"sparking",
    "voltage":"voltg voltaj voltege",
    "tripping":"triping tripp",
    "pani":"paani panii panie pni",
    "sewerage":"sewrage severage sewrege",
    "gutter":"gutar gatter gatar gutr gathr",
    "dhakkan":"dhakan dhakn dakkan dhkn",
    "motor":"motar motr",
    "tanker":"tankar tankr",
    "sookhi":"suki sukhi sokhi sooki",
    "gas":"gass gaas gss",
    "chulha":"choolha chula choola",
    "pressure":"prshr pressre presure presher",
    "road":"rood",
    "khadda":"khadday khadde",
    "footpath":"futpath",
    "kachra":"kachrah kachre kachrey",
    "dustbin":"dastbin",
    "dumper":"damper dampr dumpr",
    "building":"bldng bilding bldg",
    "crack":"crack",
    "chhat":"chath",
    "deewar":"diwar dewaarein diwarein",
    "nahi":"nhi nahin nahee nhn",
    "rahi":"rhi rahii",
    "raha":"rha rahaa",
    "rahe":"rhe rhay",
    "hai":"hy",
    "hain":"hen hae",
    "wajah":"waja vajha vaja wjh",
    "bohot":"boht bht bohat bhat bhot",
    "zyada":"zada zyadh ziada ziyada",
    "kharab":"khrab khrb kharb xarab xraab",
    "band":"bnd bund",
    "shikayat":"shkayat complant shikayt",
    "shuru":"shru shuroo",
}
# Fixed fused forms; no recursive rewrite or inference of polarity.
FUSED = {
    "bijlinahi":"bijli nahi","paninahi":"pani nahi",
    "gasnahi":"gas nahi","lightnahi":"light nahi",
    "bijliband":"bijli band","paniband":"pani band",
    "gasband":"gas band","roadkharab":"road kharab",
    "gutterchoke":"gutter choke","gasleak":"gas leak",
    "panileak":"pani leak","kachradher":"kachra dher",
    "iswajah":"is wajah","isliye":"is liye",
    "aarahi":"aa rahi","aarha":"aa raha","aaraha":"aa raha",
    "chalrhi":"chal rahi","jalrha":"jal raha",
    "kardiya":"kar diya","hogayi":"ho gayi","hogaya":"ho gaya",
}
MAX_CHARS=8192
MAX_BYTES=32768
WORD=re.compile(r"[A-Za-z]+")
# A Unicode-aware word boundary plus preservation of identifiers and URLs.
CHUNK=re.compile(r"\S+")
TOKEN=re.compile(r"\w+(?:[-'][\w]+)*", re.UNICODE)
PROTECTED=re.compile(r"[@/\\:]|www\.|\d",re.I)

def make_lexicon():
    d={}
    def add(k,v):
        if not WORD.fullmatch(k) or not all(WORD.fullmatch(w) for w in v.split(" ")):
            raise ValueError("invalid static lexicon")
        if k in d and d[k]!=v:
            raise ValueError("conflicting static lexicon")
        d[k]=v
    for canonical,variants in GROUPS.items():
        add(canonical,canonical)
        for variant in variants.split():add(variant,canonical)
    for k,v in FUSED.items():add(k,v)
    return MappingProxyType(d)

LEXICON=make_lexicon()

@dataclass(frozen=True)
class State:
    final: str|None
    arcs: tuple # sorted (input character, emitted string, destination)

@dataclass(frozen=True)
class Machine:
    states: tuple[State,...]
    start: int
    initial: str=""
    def run(self, token):
        if not isinstance(token,str) or len(token)>MAX_TOKEN or not WORD.fullmatch(token):
            return None
        q=self.start
        out=[self.initial]
        for c in token.lower():
            for sym,emit,dst in self.states[q].arcs:
                if sym==c:
                    out.append(emit);q=dst;break
            else:return None
        final=self.states[q].final
        return None if final is None else "".join(out)+final

MAX_TOKEN=max(map(len,LEXICON))

def trie(mapping):
    states=[{"final":None,"arcs":{}}]
    for word,value in sorted(mapping.items()):
        q=0
        for c in word:
            arcs=states[q]["arcs"]
            if c not in arcs:
                arcs[c]=len(states);states.append({"final":None,"arcs":{}})
            q=arcs[c]
        states[q]["final"]=value
    return Machine(tuple(State(s["final"],tuple((c,"",v) for c,v in sorted(s["arcs"].items()))) for s in states),0)

def lcp(a,b):
    i=0
    while i<min(len(a),len(b)) and a[i]==b[i]:i+=1
    return a[:i]

def minimise(m):
    """For an acyclic trie, push longest common output prefixes towards start,
    then merge equivalent residual-output states bottom-up. Same algorithm
    with empty outputs yields the minimal partial DFA (implicit rejecting sink).
    """
    prefixes={}
    signatures={}
    remap={}
    states=[]
    # Trie edges point to later nodes; reverse topological order.
    for q in reversed(range(len(m.states))):
        s=m.states[q]
        choices=([s.final] if s.final is not None else [])+[o+prefixes[t] for _,o,t in s.arcs]
        if not choices:raise ValueError("dead trie state")
        p=choices[0]
        for z in choices[1:]:p=lcp(p,z)
        prefixes[q]=p
        final=None if s.final is None else s.final[len(p):]
        arcs=tuple((c,(o+prefixes[t])[len(p):],remap[t]) for c,o,t in s.arcs)
        sig=(final,arcs)
        if sig not in signatures:
            signatures[sig]=len(states);states.append(State(final,arcs))
        remap[q]=signatures[sig]
    return Machine(tuple(states),remap[m.start],m.initial+prefixes[m.start])

RAW=trie(LEXICON)
FST=minimise(RAW)
RAW_DFA=trie({k:"" for k in LEXICON})
DFA=minimise(RAW_DFA)

def recognise(token):
    """True iff a known lexicon token is accepted, not a language detector."""
    return DFA.run(token) is not None

def enumerate_language(m):
    """All accepted input-output pairs; traverses every finite accepted path."""
    out={}
    stack=[(m.start,"",m.initial)]
    while stack:
        q,w,v=stack.pop()
        s=m.states[q]
        if s.final is not None:out[w]=v+s.final
        stack.extend((t,w+c,v+o) for c,o,t in s.arcs)
    return out

def check_text(text):
    if not isinstance(text,str):raise TypeError("text must be a string")
    if len(text)>MAX_CHARS:raise ValueError("input too long")
    if any(unicodedata.category(c) in {"Cc","Cf","Cs"} and c not in "\t\n\r" for c in text):
        raise ValueError("unsupported control or format character")
    if len(text.encode("utf-8"))>MAX_BYTES:raise ValueError("input too long")

def normalize(text):
    """Pure bounded text adapter. Known standalone ASCII words only.
    Unknown text, punctuation, whitespace and protected chunks pass through.
    No HTML escaping or PII redaction: downstream callers retain these duties.
    """
    check_text(text)
    def chunk(m):
        s=m.group()
        if PROTECTED.search(s) or any(ord(c)>127 for c in s):return s
        def token(t):
            w=t.group()
            out=FST.run(w)
            return w if out is None else out
        return TOKEN.sub(token,s)
    return CHUNK.sub(chunk,text)

def stats(m):
    return {"states":len(m.states),"arcs":sum(len(s.arcs) for s in m.states),"start":m.start}

def dot(m,name):
    # Labels from fixed validated ASCII lexicon; no citizen input.
    lines=["digraph "+name+" {","rankdir=LR;","start [shape=point];",f'start -> q{m.start} [label="{m.initial}"];']
    for q,s in enumerate(m.states):
        shape="doublecircle" if s.final is not None else "circle"
        label=f"q{q}" if s.final is None else f"q{q} / {s.final}"
        lines.append(f'q{q} [shape={shape},label="{label}"];')
        for c,o,t in s.arcs:lines.append(f'q{q} -> q{t} [label="{c}:{o}"];')
    return "\n".join(lines+["}"])+"\n"
