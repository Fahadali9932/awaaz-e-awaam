import unittest
from research.scar.contracts import Department, Reason, TokenState, TimeState, Assertion
from research.scar.lexical import normalize, canonical_text, weighted_distance, segment_candidates
from research.scar.features import analyze, mask_text
from research.scar.inference import RULES
from research.scar.ontology import compatible
from research.scar.routing import SCAR, Policy, assess, decide
from research.scar.models import Scores, Example, ClassicalModels, validate_partitions
from research.scar.calibration import evaluate, calibrate

class LexicalTests(unittest.TestCase):
    def test_aliases(self):
        for a,b in [("light ni arhi","light nahi aa rahi"),("bjli nhi aari","bijli nahi aa rahi"),("paniniarha","pani nahi aa raha"),("trans former jalgya","transformer jal gaya"),("ghrme kchra jma ha","ghar mein kachra jama ha")]:
            with self.subTest(a=a): self.assertEqual(canonical_text(normalize(a)),b)
    def test_ambiguous(self):
        t=normalize("mtr").tokens[0]
        self.assertEqual(t.state,TokenState.AMBIGUOUS)
        self.assertIn("motor",t.alternatives)
    def test_distinctions(self):
        self.assertEqual(canonical_text(normalize("nal nala kam kaam motor meter gas ghas")),"nal nala kam kaam motor meter gas ghas")
        self.assertEqual(canonical_text(normalize("5 km")),"5 km")
    def test_provenance(self):
        r=normalize("  trans former jalgya")
        for t in r.tokens: self.assertEqual(t.span.extract(r.source),t.original)
    def test_distance(self):
        self.assertEqual(weighted_distance("pani","pani"),0.)
        self.assertLess(weighted_distance("paani","pani"),weighted_distance("ghas","pani"))
    def test_mask(self):
        text="pani ni arha 03001234567 abc@example.com 12345-1234567-1"
        masked=mask_text(text)
        self.assertEqual(len(text),len(masked))
        self.assertNotIn("03001234567",masked); self.assertNotIn("@",masked)
        self.assertNotIn("12345-1234567-1",masked)

class SemanticTests(unittest.TestCase):
    def test_explicit_six(self):
        for text,department in [
          ("light ni arhi",Department.KELECTRIC),("gali ki light nahi jalti",Department.KMC),
          ("pani ki line phat gayi ha",Department.KWSC),("gas nahi aa rahi",Department.SSGC),
          ("gali mein kachra jama ha",Department.SSWMB),("imarat ka pillar kamzor ha",Department.SBCA)]:
            with self.subTest(text=text):
                e=assess(analyze(text).semantic)
                self.assertEqual(e.supported,frozenset([department])); self.assertIsNone(e.block)
    def test_contrast(self):
        e=assess(analyze("bijli ka masla nahi ha magar pani nahi aa raha").semantic)
        self.assertEqual(e.supported,{Department.KWSC}); self.assertIsNone(e.block)
    def test_elliptical(self):
        e=assess(analyze("bijli theek ha magar pani nahi").semantic)
        self.assertEqual(e.supported,{Department.KWSC})
    def test_resolved(self):
        a=analyze("kal gas band thi ab aa gayi ha")
        self.assertFalse(assess(a.semantic).supported)
        self.assertEqual(assess(a.semantic).block,Reason.REVIEW_NO_ACTIVE_FAULT)
    def test_multi(self):
        for s in ("pani nahi aa raha aur gas nahi aa rahi","pani aur gas dono band hain"):
            with self.subTest(s=s): self.assertEqual(assess(analyze(s).semantic).block,Reason.REVIEW_MULTI_DEPARTMENT)
    def test_alternative(self):
        self.assertEqual(assess(analyze("pani ya gas band ha").semantic).block,Reason.REVIEW_AMBIGUITY)
    def test_inference_inventory(self):
        self.assertEqual(len(RULES),36)
        self.assertEqual(len({r.id for r in RULES}),36)
        for r in RULES: self.assertTrue(compatible(r.concept,r.fault),r.id)
    def test_implicit(self):
        e=assess(analyze("puray mohallay ke pankhay ek sath band ho gaye").semantic)
        self.assertEqual(e.supported,{Department.KELECTRIC})
    def test_hazard(self):
        a=analyze("shayad gas ki line leak ho rahi ha")
        self.assertTrue(a.semantic.safety)
        self.assertEqual(assess(a.semantic).block,Reason.REVIEW_AMBIGUITY)

class RoutingTests(unittest.TestCase):
    def setUp(self):
        self.a=analyze("light ni arhi")
        self.s=Scores({d:(.95 if d is Department.KELECTRIC else .01) for d in Department},.98)
        self.p=Policy(dict.fromkeys(Department,.8),dict.fromkeys(Department,.2),.9,calibrated=True)
    def test_no_untrained_route(self):
        self.assertTrue(SCAR().classify("light ni arhi").review)
    def test_simulated_policy(self):
        self.assertEqual(decide(self.a,self.s,self.p).department,Department.KELECTRIC)
        self.assertTrue(decide(self.a,self.s,Policy(self.p.department_thresholds,self.p.margins,.99,calibrated=True)).review)
    def test_conflict(self):
        scores=Scores({d:(.95 if d is Department.KWSC else .01) for d in Department},.98)
        self.assertEqual(decide(self.a,scores,self.p).reason,Reason.REVIEW_CONTRADICTION)
    def test_boundary_overrides_score(self):
        for s in ("pani aur gas dono band hain","kal gas band thi ab aa gayi ha","meter kharab ha"):
            with self.subTest(s=s): self.assertTrue(decide(analyze(s),self.s,self.p).review)
    def test_partition_leakage(self):
        e=Example("test",None,False,"one")
        with self.assertRaises(ValueError): validate_partitions([e],[Example("other",None,False,"one")])
    def test_classical_smoke(self):
        # Tiny invented fixtures solely for exercising mathematical interfaces;
        # no real dataset training, no saved weights, no accuracy claim.
        base=[("bijli nahi aa rahi",Department.KELECTRIC),("sarak toot gayi",Department.KMC),("pani band ha",Department.KWSC),("gas band ha",Department.SSGC),("kachra jama ha",Department.SSWMB),("imarat ka pillar kamzor ha",Department.SBCA)]
        def make(prefix):
            return [Example(prefix+" "+s,d,True,prefix+str(i)) for i,(s,d) in enumerate(base)]+[Example(prefix+" mobile kharab ha",None,False,prefix+"b")]
        rows=make("train")
        for kind in ("logistic","nb","svm"):
            with self.subTest(kind=kind):
                m=ClassicalModels(kind).fit(rows)
                scores=m.scores([self.a])[0]
                self.assertAlmostEqual(sum(scores.departments.values()),1.)
                self.assertEqual(set(scores.departments),set(Department))
                policy,metrics=calibrate(m,make("prob"),make("policy"))
                self.assertEqual(metrics.singles,6)
                self.assertEqual(metrics.correct+metrics.wrong_routes+metrics.false_reviews,6)
                self.assertIsInstance(SCAR(m,policy).classify("light ni arhi").review,bool)
if __name__=="__main__": unittest.main()
