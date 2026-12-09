import unittest
from collections import Counter
from research.scar.contracts import (Department, Span, Token, TokenState, LexicalResult, FaultFrame, Assertion, TimeState, Certainty, Ownership, SemanticResult, IssueRelation, Relation, Decision, Reason)
from research.scar.ontology import CONCEPTS, FAULTS, compatible, lexical_candidates, candidate_department

class ContractTests(unittest.TestCase):
    def test_source_provenance(self):
        t=Token(Span(0,4),"lite","light",TokenState.NORMALIZED)
        LexicalResult("lite ni arhi",(t,))
        with self.assertRaises(ValueError): LexicalResult("bike ni arhi",(t,))
    def test_invalid_span(self):
        for a,b in ((-1,2),(2,2),(3,2)):
            with self.subTest(a=a,b=b), self.assertRaises(ValueError): Span(a,b)
    def test_unknown_preserved(self):
        with self.assertRaises(ValueError): Token(Span(0,3),"xyz","gas",TokenState.UNKNOWN)
    def test_ambiguity_preserved(self):
        with self.assertRaises(ValueError): Token(Span(0,3),"mtr","meter",TokenState.AMBIGUOUS)
        Token(Span(0,3),"mtr","mtr",TokenState.AMBIGUOUS,("meter","motor"))
    def test_safety_independent(self):
        f=FaultFrame("a",("G02",),("F05",),Assertion.AFFIRMED,TimeState.UNKNOWN,Certainty.SUSPECTED,Ownership.UNKNOWN,(Span(0,3),),safety=True)
        self.assertFalse(f.actionable)
        self.assertTrue(SemanticResult((f,)).safety)
    def test_time_and_assertion(self):
        for assertion in Assertion:
            for time in TimeState:
                for certainty in Certainty:
                    f=FaultFrame("a",("E01",),("F01",),assertion,time,certainty,Ownership.UTILITY,(Span(0,3),))
                    self.assertEqual(f.actionable,assertion is Assertion.AFFIRMED and time in (TimeState.CURRENT,TimeState.RECURRING) and certainty in (Certainty.REPORTED,Certainty.INFERRED))
    def test_dangling_relation(self):
        with self.assertRaises(ValueError): SemanticResult((),(IssueRelation("a","b",Relation.OR,(Span(0,1),)),))
    def test_decision_contract(self):
        self.assertTrue(Decision(None,Reason.REVIEW_UNCALIBRATED).review)
        self.assertFalse(Decision(Department.KMC,Reason.ROUTE_EXPLICIT).review)
        with self.assertRaises(ValueError): Decision(Department.KMC,Reason.REVIEW_AMBIGUITY)
        with self.assertRaises(ValueError): Decision(None,Reason.ROUTE_EXPLICIT)

class OntologyTests(unittest.TestCase):
    def test_inventory(self):
        self.assertEqual(len(CONCEPTS),54)
        self.assertEqual(len(FAULTS),24)
        self.assertEqual(Counter(c.department.value for c in CONCEPTS.values()),dict(kelectric=8,kmc=9,kwsc=9,ssgc=9,sswmb=9,sbca=10))
        for c in CONCEPTS.values():
            self.assertTrue(c.aliases and c.faults)
            self.assertTrue(c.faults<=FAULTS.keys())
    def test_all_1296_pairs(self):
        for c in CONCEPTS.values():
            for fault in FAULTS:
                self.assertEqual(compatible(c.id,fault),fault in c.faults)
        self.assertFalse(compatible("X01","F01"))
    def test_amendments(self):
        expected={"E02":[5],"E03":[1,3],"E04":[3],"M02":[2,3],"M04":[9],"M09":[3],"W06":[3],"W08":[5,17],"W09":[2],"G03":[3],"G05":[3],"S03":[6],"S04":[24]}
        for c,fs in expected.items():
            for f in fs:
                with self.subTest(c=c,f=f): self.assertTrue(compatible(c,f"F{f:02}"))
    def test_ambiguous_aliases(self):
        self.assertEqual({c.department for c in lexical_candidates("meter")},{Department.KELECTRIC,Department.KWSC,Department.SSGC})
        self.assertEqual({c.department for c in lexical_candidates("light")},{Department.KELECTRIC,Department.KMC})
        self.assertNotEqual(lexical_candidates("nal"),lexical_candidates("nala"))
    def test_ownership(self):
        self.assertIsNone(candidate_department("E01","F01",Ownership.PRIVATE))
        self.assertIsNone(candidate_department("W06","F17",Ownership.UNKNOWN))
        self.assertEqual(candidate_department("E01","F01",Ownership.UTILITY),Department.KELECTRIC)
        self.assertEqual(candidate_department("B01","F16",Ownership.PRIVATE),Department.SBCA)
        self.assertTrue(CONCEPTS["M01"].jurisdiction_conditional)
        self.assertIsNone(candidate_department("M01","F01",Ownership.MUNICIPAL))

if __name__=="__main__": unittest.main()
