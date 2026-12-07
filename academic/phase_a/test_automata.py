"""Exhaustive finite-language proof and security/property tests."""
import unittest
import random
import string
import time
from functools import reduce
from automata import *

class AutomataTests(unittest.TestCase):
    def test_full_transducer_equivalence(self):
        self.assertEqual(enumerate_language(RAW),dict(LEXICON))
        self.assertEqual(enumerate_language(FST),dict(LEXICON))
    def test_full_recogniser_equivalence(self):
        expected={k:"" for k in LEXICON}
        self.assertEqual(enumerate_language(RAW_DFA),expected)
        self.assertEqual(enumerate_language(DFA),expected)
    def test_strict_minimisation(self):
        for raw,m in ((RAW,FST),(RAW_DFA,DFA)):
            self.assertLess(len(m.states),len(raw.states))
            self.assertEqual(len(set(m.states)),len(m.states))
            residual=[]
            for q in range(len(m.states)):
                lang=enumerate_language(Machine(m.states,q))
                residual.append(tuple(sorted(lang.items())))
                self.assertTrue(lang)
                self.assertEqual(reduce(lcp,lang.values()),"")
            self.assertEqual(len(set(residual)),len(m.states))
    def test_structure(self):
        for m in (FST,DFA):
            reach=set();stack=[m.start]
            while stack:
                q=stack.pop()
                if q in reach:continue
                reach.add(q);s=m.states[q]
                self.assertEqual(len({a[0] for a in s.arcs}),len(s.arcs))
                for c,o,t in s.arcs:
                    self.assertLess(t,q);self.assertTrue(WORD.fullmatch(c))
                    stack.append(t)
            self.assertEqual(reach,set(range(len(m.states))))
    def test_every_token_and_case(self):
        for k,v in LEXICON.items():
            for x in (k,k.upper(),k.title()):
                self.assertEqual(FST.run(x),v)
                self.assertTrue(recognise(x))
    def test_prefix_and_suffix(self):
        for k in LEXICON:
            for x in (k[:-1],k+"x","x"+k,k[:1],k[1:]):
                self.assertEqual(FST.run(x),LEXICON.get(x))
                self.assertEqual(recognise(x),x in LEXICON)
    def test_six_departments(self):
        examples={"bejli nhi aa rhi":"bijli nahi aa rahi","paani ki gutr band":"pani ki gutter band","gaas ka prshr":"gas ka pressure","rood khrab":"road kharab","kachrah ka dastbin":"kachra ka dustbin","bldng ki chath":"building ki chhat"}
        for x,y in examples.items():self.assertEqual(normalize(x),y)
    def test_negation_and_causality(self):
        self.assertEqual(normalize("Bijlinahi aarahi iswajah se motar bnd hy."),"bijli nahi aa rahi is wajah se motor band hai.")
        self.assertEqual(normalize("gas leak nahi; road kharab hai"),"gas leak nahi; road kharab hai")
        self.assertEqual(normalize("pani hogaya, gas ab band hai"),"pani ho gaya, gas ab band hai")
    def test_whitespace_punctuation(self):
        self.assertEqual(normalize(" \tbejli,\n(paani)!  ")," \tbijli,\n(pani)!  ")
    def test_unknown_identity(self):
        for x in ("Karachi Clifton unknown","he h ni nai","pipelineX my_bijlee","paani-pipe","پانی نہیں","paanié","ébijlee","Zara Ahmed"):
            self.assertEqual(normalize(x),x)
    def test_protected_identifiers(self):
        for x in ("bijlee@example.invalid","@paani","https://example.invalid/bijlee","www.example.invalid/paani","bijlee123","C:\\bijlee","/paani","03123456789","bijlee:secret"):
            self.assertEqual(normalize(x),x)
    def test_no_executable_interpretation(self):
        for x in ("<script>alert(1)</script>","$(id)","'; DROP TABLE complaints; --","../../etc/passwd","{{7*7}}","__proto__","%n"):
            self.assertEqual(normalize(x),x)
    def test_bad_inputs(self):
        for x in (None,1,{},[],b"abc"):
            with self.assertRaises(TypeError):normalize(x)
        for x in ("\0","\x1b","\x7f","\u202e","\u2066","\u200b","\ud800"):
            with self.assertRaises(ValueError):normalize("paani"+x)
    def test_bounds(self):
        self.assertEqual(normalize("x"*MAX_CHARS),"x"*MAX_CHARS)
        self.assertEqual(normalize("🙂"*MAX_CHARS),"🙂"*MAX_CHARS)
        with self.assertRaises(ValueError):normalize("x"*(MAX_CHARS+1))
        self.assertEqual(normalize(""),"")
    def test_idempotence_exhaustive(self):
        for k,v in LEXICON.items():
            self.assertEqual(normalize(k),v)
            self.assertEqual(normalize(v),v)
    def test_fuzz_exact_token_oracle(self):
        rng=random.Random(20261208)
        for _ in range(25000):
            x="".join(rng.choices(string.ascii_letters,k=rng.randint(0,30)))
            self.assertEqual(FST.run(x),LEXICON.get(x.lower()))
            self.assertEqual(recognise(x),x.lower() in LEXICON)
    def test_fuzz_mixed_complaints(self):
        rng=random.Random(5700);words=list(LEXICON)+["Karachi","paaniX","@paani","hello","123","نام"]
        for _ in range(3000):
            xs=rng.choices(words,k=rng.randrange(1,21))
            sep=rng.choice([" ","\t","\n",", "])
            x=sep.join(xs);y=sep.join(LEXICON.get(z,z) for z in xs)
            self.assertEqual(normalize(x),y)
            self.assertEqual(normalize(y),y)
    def test_mutability(self):
        with self.assertRaises(TypeError):LEXICON["bad"]="good"
        with self.assertRaises(AttributeError):FST.start=99
    def test_bounded_work(self):
        t=time.perf_counter()
        for x in ("x"*8192,"a-"*4096,"paani "*1365,"."*8192,"🙂"*8192):
            normalize(x)
        self.assertLess(time.perf_counter()-t,5)
if __name__=="__main__":
    unittest.main(verbosity=2)
