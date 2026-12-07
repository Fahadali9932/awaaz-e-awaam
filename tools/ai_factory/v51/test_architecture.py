import unittest,tempfile
from pathlib import Path
from contracts import *
from extractor import predict
from diagnose import diagnose
from registry import Registry
from controller import Controller
from guardian import compare,BUCKETS

class ReasoningTests(unittest.TestCase):
    def test_resolved_causal_dual(self):
        t="Gas ka masla pehle tha ab theek hai lekin bijli 5 din se nahi aa rahi jiski wajah se motor nahi chal rahi aur gutter bhi phata hua hai"
        g,p=predict(t)
        self.assertEqual(p.departments,("kelectric","kwsc"))
        self.assertEqual([x.state for x in g.issues],[State.RESOLVED,State.ACTIVE,State.CONSEQUENCE,State.ACTIVE])
        self.assertEqual(g.issues[2].parent,g.issues[1].id)
    def test_three(self):
        g,p=predict("Transformer jal gaya hai aur gutter phata hai aur kachra jama hai")
        self.assertTrue(p.review)
        self.assertEqual(len(p.candidates),3)
    def test_denied(self):
        g,p=predict("Transformer nahi jala aur gutter phata hai")
        self.assertEqual(p.departments,("kwsc",))
        self.assertEqual(g.issues[0].state,State.NEGATED)
    def test_vague(self):
        self.assertTrue(predict("kuch ajeeb ho raha hai")[1].review)
    def test_out_of_scope(self):
        self.assertTrue(predict("passport application ka masla")[1].review)
    def test_invalid_graph(self):
        with self.assertRaises(ValueError):Graph("abc",(Issue("x",0,3,"xyz","kmc",State.ACTIVE,Relation.ROOT),),"v")
    def test_confidence(self):
        t="road broken";g=Graph(t,(Issue("i",0,len(t),t,"kmc",State.ACTIVE,Relation.ROOT,"road","broken",confidence=.1),),"v")
        self.assertTrue(route(g).review)

def fixture(id="c1",part=Partition.DIAGNOSTIC,source=Source.HUMAN_VERIFIED,text="gutter phata hai",family="f1"):
    issue=Issue("i",0,len(text),text,"kwsc",State.ACTIVE,Relation.ROOT,"gutter","phata")
    return Case(id,text,Decision(("kwsc",),False,"gold"),source,part,Graph(text,(issue,),"annotation"),family)

class RegistryTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.path=Path(self.tmp.name)/"registry.sqlite";self.r=Registry(self.path)
    def tearDown(self):self.r.close();self.tmp.cleanup()
    def test_diagnose_and_persist(self):
        c=fixture();bad=Graph(c.text,(Issue("x",0,len(c.text),c.text,"kwsc",State.RESOLVED,Relation.HISTORICAL,"gutter","phata"),),"v")
        p=Decision((),True,"wrong")
        errors=diagnose(c,p,bad)
        self.assertIn("ISSUE_STATE_MISMATCH",[e.code for e in errors])
        self.r.record(c,"v",p,bad);self.r.record(c,"v",p,bad)
        self.assertEqual(self.r.summary("v")["incorrect"],1)
        self.r.close();self.r=Registry(self.path)
        self.assertEqual(self.r.summary("v")["total"],1)
        _,plan=self.r.create_plan("v",100)
        self.assertEqual(sum(plan["targeted"].values())+plan["balanced_general"],100)
        self.assertGreater(plan["targeted"]["state"],0)
    def test_no_fake_attribution(self):
        self.r.record(fixture(),"v",Decision((),True,"wrong"))
        _,plan=self.r.create_plan("v",100)
        self.assertEqual(plan["targeted"],{"requires_component_annotation":75})
    def test_locked_and_conflict(self):
        with self.assertRaises(ValueError):self.r.put(fixture(part=Partition.LOCKED_TEST))
        self.r.put(fixture())
        with self.assertRaises(ValueError):self.r.put(fixture(id="copy"))
    def test_correction_guards(self):
        c=fixture(part=Partition.TRAIN)
        self.assertTrue(self.r.validate_correction(c,set(),set()))
        with self.assertRaises(ValueError):self.r.validate_correction(c,{c.text_hash},set())
        with self.assertRaises(ValueError):self.r.validate_correction(c,set(),{"f1"})
        with self.assertRaises(ValueError):self.r.validate_correction(fixture(part=Partition.CALIBRATION),set(),set())
        with self.assertRaises(ValueError):self.r.validate_correction(fixture(part=Partition.TRAIN,source=Source.SYNTHETIC_ANNOTATED),set(),set())
    def test_controller(self):
        pid,_=self.r.create_plan("v",1)
        m=Controller(self.r).prepare(pid,[fixture(part=Partition.TRAIN)],set(),set())
        self.assertFalse(m["training_authorized"])
        with self.assertRaises(ValueError):Controller(self.r).prepare(pid,[fixture(part=Partition.TRAIN)],set(),set())

def report(correct=90):
    def metric(n,c):return {"total":n,"correct":c,"accuracy_pct":100*c/n}
    m={"all":metric(6000,correct*60)}
    for k in BUCKETS:m["bucket:"+k]=metric(600,correct*6)
    for d in DEPARTMENTS:m["single:"+d]=metric(100,correct)
    m["all"].update(auto_precision_pct=correct,review_recall_pct=correct,coverage_pct=80,over_two=0)
    return {"metrics":m,"dataset_hash":"data","label_hash":"labels","protocol":"same","p95_ms":8,"partition":"locked_test","human_verified_count":1000,"human_validation_passed":True}
class GuardianTests(unittest.TestCase):
    def test_gates(self):
        self.assertTrue(compare(report(90),report(99))["passed"])
        self.assertFalse(compare(report(90),report(95))["passed"])
        a=report(99);a["dataset_hash"]="different";self.assertFalse(compare(report(),a)["passed"])
        a=report(99);a["metrics"]["single:kelectric"]["accuracy_pct"]=10;self.assertFalse(compare(report(),a)["passed"])
    def test_version(self):
        with tempfile.TemporaryDirectory() as td:
            r=Registry(Path(td)/"db");r.register_version("v50",None,"a","frozen");r.register_version("candidate","v50","b")
            self.assertEqual(Controller(r).assess("candidate",report(),report(95))["status"],"rejected")
            with self.assertRaises(ValueError):r.decide_version("v50",{"passed":True})
            r.close()
if __name__=="__main__":unittest.main(verbosity=2)
