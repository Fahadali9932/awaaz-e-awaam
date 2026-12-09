"""Deterministic lexical candidates. Approximate candidates never silently replace text."""
import re, unicodedata, math
from collections import defaultdict
from functools import lru_cache
from .contracts import Span, Token, TokenState, LexicalResult
from .ontology import CONCEPTS

ALIASES = {
"bjli":"bijli","bijlee":"bijli","bijalii":"bijli","lite":"light","lait":"light","lyte":"light",
"transfarmer":"transformer","transfomer":"transformer","khmba":"khamba","metar":"meter","meetar":"meter",
"sadak":"sarak","sark":"sarak","gallee":"gali","futpath":"footpath","streetlite":"streetlight",
"naala":"nala","paani":"pani","panni":"pani","pni":"pani","nall":"nal","pipline":"pipeline",
"gatar":"gutter","gutar":"gutter","sewerij":"sewerage","dhakan":"dhakkan","ges":"gas","gaas":"gas",
"chula":"chulha","choolha":"chulha","regulater":"regulator","reglator":"regulator",
"presure":"pressure","preshar":"pressure","leek":"leak","leakij":"leakage","leekage":"leakage",
"kchra":"kachra","kachraa":"kachra","kura":"koora","kooraa":"koora","kuda":"koora","sfai":"safai",
"safaai":"safai","jharu":"jharoo","dastbin":"dustbin","badboo":"badbu","emarat":"imarat",
"imaarat":"imarat","tamir":"tameer","diwar":"deewar","dewar":"deewar","bunyad":"buniyad",
"bunyaad":"buniyad","pilar":"pillar","pillor":"pillar","mnzil":"manzil","manzeel":"manzil","naksha":"naqsha",
"bnd":"band","khrab":"kharab","kharb":"kharab","khraab":"kharab","tuta":"toota","jma":"jama",
"ziada":"zyada","ziyada":"zyada","draar":"darar","daraar":"darar","gayab":"ghayab","ghaib":"ghayab",
"ghr":"ghar","hmare":"hamare","rat":"raat","bht":"bohot","msla":"masla","plz":"please","kr":"kar",
"jalgya":"jal gaya","phatgya":"phat gaya","girgya":"gir gaya","hogya":"ho gaya","hogayi":"ho gayi",
"arhi":"aa rahi","aarhi":"aa rahi","aarahi":"aa rahi","aari":"aa rahi",
"arha":"aa raha","aarha":"aa raha","aaraha":"aa raha","arhe":"aa rahe",
"gharme":"ghar mein","ghrme":"ghar mein","abtheekha":"ab theek ha","bijliniarhi":"bijli nahi aa rahi",
"paniniarha":"pani nahi aa raha","nahiari":"nahi aa rahi","kharabho":"kharab ho",
"ni":"nahi","nhi":"nahi","nahin":"nahi",
}
PROTECTED = frozenset("nahi na mat kal aaj ab pehle subah raat se roz lekin magar balkay kyunke kyunki shayad lagta agar ya aur woh iska uska jiski ghar gali andar bahar ek do teen kam kaam zyada ha hai tha thi hain".split())
AMBIG = {"mtr":("meter","motor","metre"),"nai":("nahi","nayi"),"kl":("kal","kl"),"km":("kam","kilometre"),"me":("mein","me")}
MERGE = {("trans","former"):"transformer",("pipe","line"):"pipeline",("dust","bin"):"dustbin",("street","light"):"streetlight",("foot","path"):"footpath"}
KNOWN = frozenset(w for c in CONCEPTS.values() for a in c.aliases for w in a.split()) | frozenset(w for a in ALIASES.values() for w in a.split()) | PROTECTED | frozenset("yar please band theek aa aana raha rahi rahe gayi gaya gaye jal jalti jalna chalta chalti chal raha kharab toot toota tooti phat leak leakage jama masla koi issue normal saaf ganda kamzor darar jhuk dhuwan spark chingari reading units bill repair phir tak abhi din mahina hafte poora pura mohalla paros nahi kholne nikalta nikal nikalti hai ha mein ka ki ke ko ne par pe wala wali hain tha thi hua hui ho kar karta karti raha rahi rahe diya gayi dobara baar saath sath sab sirf bas bhi meter motor bulb fridge fan pankha chulha burner lpg cylinder private sarkari public approved permission ijazat baghair zameen sarak pani gas bijli kachra".split())
# Do not use destructive phonetic folding for protected/short words.
def phonetic_key(word):
    return re.sub("[aeiou]", "", word.casefold())
def weighted_distance(a,b):
    n,m=len(a),len(b); d=[[0.]*(m+1) for _ in range(n+1)]
    for i in range(1,n+1): d[i][0]=d[i-1][0]+1
    for j in range(1,m+1): d[0][j]=d[0][j-1]+1
    for i in range(1,n+1):
        for j in range(1,m+1):
            x,y=a[i-1],b[j-1]
            sub=0 if x==y else .35 if x in "aeiou" and y in "aeiou" else .5 if (x,y) in {("s","z"),("z","s"),("d","r"),("r","d")} else 1
            delete=.25 if i>1 and x==a[i-2] else 1
            insert=.25 if j>1 and y==b[j-2] else 1
            d[i][j]=min(d[i-1][j]+delete,d[i][j-1]+insert,d[i-1][j-1]+sub)
            if i>1 and j>1 and x==b[j-2] and a[i-2]==y: d[i][j]=min(d[i][j],d[i-2][j-2]+.75)
    return d[n][m]
def similarity(a,b,context=0.):
    if not a or not b: return 0.
    def grams(s): return {s[i:i+2] for i in range(len(s)-1)}
    ga,gb=grams(a),grams(b)
    g=len(ga&gb)/len(ga|gb) if ga|gb else float(a==b)
    e=max(0.,1-weighted_distance(a,b)/max(len(a),len(b)))
    p=float(bool(phonetic_key(a)) and phonetic_key(a)==phonetic_key(b))
    return .35*e+.25*g+.15*p+.25*max(0.,min(1.,context))
def segment_candidates(word):
    """Bounded DP over exact lexicon, no automatic acceptance of speculative splits."""
    if len(word)>64 or len(word)<6: return ()
    dp={0:((),)}
    for i in range(1,len(word)+1):
        paths=[]
        for j in range(max(0,i-24),i):
            w=word[j:i]
            if len(w)<2 or w not in KNOWN and w not in ALIASES: continue
            for p in dp.get(j,()):
                if len(p)<5: paths.append(p+(ALIASES.get(w,w),))
        if paths: dp[i]=tuple(sorted(set(paths),key=lambda p:(len(p),p))[:4])
    return tuple(" ".join(p) for p in dp.get(len(word),()) if len(p)>1)
@lru_cache(maxsize=8192)
def approximate_candidates(w):
    # Context-free candidate retrieval only; source spans and protected tokens remain uncached.
    seg=segment_candidates(w); candidates=[]
    if 4<=len(w)<=32:
        for k in KNOWN:
            if abs(len(k)-len(w))<=2 and k not in PROTECTED:
                s=similarity(w,k)
                if s>=.48: candidates.append((s,k))
    return tuple(dict.fromkeys((w,)+seg+tuple(k for _,k in sorted(candidates,key=lambda x:(-x[0],x[1]))[:3])))

_WORD=re.compile(r"[A-Za-z]+(?:'[A-Za-z]+)?|[0-9]+(?:[./-][0-9]+)*|[^\s]",re.UNICODE)
def normalize(source):
    if not isinstance(source,str): raise TypeError("text required")
    if len(source)>20000: raise ValueError("complaint exceeds research limit")
    matches=list(_WORD.finditer(source)); result=[]; i=0
    while i<len(matches):
        m=matches[i]; raw=m.group(); w=unicodedata.normalize("NFKC",raw).casefold()
        nextw=matches[i+1].group().casefold() if i+1<len(matches) else ""
        prev=matches[i-1].group().casefold() if i else ""
        end=m.end(); canon=w; state=TokenState.EXACT; rule="N01"; alt=()
        if (w,nextw) in MERGE and source[m.end():matches[i+1].start()].isspace():
            end=matches[i+1].end(); canon=MERGE[w,nextw]; state=TokenState.NORMALIZED; rule="N10"; i+=1
        elif w=="km" and prev.isdigit(): canon=w; state=TokenState.PROTECTED; rule="N16"
        elif w in ("km","kl","me","nai"):
            if w=="km" and nextw in ("ha","hai","aa"): canon="kam"; state=TokenState.NORMALIZED; rule="N08"
            elif w=="kl" and nextw in ("raat","rat","subah","se"): canon="kal"; state=TokenState.PROTECTED; rule="N14"
            elif w=="me" and prev in ("ghar","ghr","gali","kamray","mohallay","us","is"): canon="mein"; state=TokenState.NORMALIZED; rule="N08"
            elif w=="nai" and nextw in ("arhi","arha","aa","aari","aarahi","aaraha"): canon="nahi"; state=TokenState.PROTECTED; rule="N13"
            else: alt=AMBIG[w]; state=TokenState.AMBIGUOUS; rule="N15"
        elif w in AMBIG: alt=AMBIG[w]; state=TokenState.AMBIGUOUS; rule="N15"
        elif w in PROTECTED or raw[0].isdigit() or not raw.isalpha(): state=TokenState.PROTECTED; rule="N16"
        elif w in ("ni","nhi","nahin"): canon="nahi"; state=TokenState.PROTECTED; rule="N13"
        elif w in KNOWN and w not in ALIASES: pass
        elif w in ALIASES: canon=ALIASES[w]; state=TokenState.NORMALIZED; rule="N05-N12"
        else:
            reduced=re.sub(r"(.)\1{2,}",r"\1",w)
            if reduced in KNOWN or reduced in ALIASES:
                canon=ALIASES.get(reduced,reduced); state=TokenState.NORMALIZED; rule="N04"
            else:
                alt=approximate_candidates(w)
                if len(alt)>1: state=TokenState.AMBIGUOUS; rule="N15"
                else: canon=raw; alt=(); state=TokenState.UNKNOWN; rule="N17"
        result.append(Token(Span(m.start(),end),source[m.start():end],canon,state,alt,rule))
        i+=1
    return LexicalResult(source,tuple(result))

def canonical_text(result):
    return " ".join(t.canonical for t in result.tokens)
