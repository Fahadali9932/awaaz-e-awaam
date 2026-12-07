import unittest
from arbitration import policy,audit_route,configs,is_correct
from contracts import Graph,Issue,State,Relation
class TestArbitration(unittest.TestCase):
    def setUp(self):
        self.base={"departments":["kelectric"],"review":False,"candidates":["kelectric"],"reason":"BASE"}
        self.e={"active":{"kelectric":.99},"excluded":{},"conflict":0.,"uncertain":0.,"outside":0.}
        self.cfg={"mode":"hybrid","threshold":.85,"veto":True,"correct":True,"rescue":False}
    def test_baseline_identity(self):
        self.assertEqual(policy(self.base,self.e,next(configs()))[0],self.base)
    def test_no_unsupported_addition(self):
        self.e["active"]["kwsc"]=.60
        self.assertEqual(policy(self.base,self.e,self.cfg)[0],self.base)
    def test_corroborated_addition(self):
        self.e["active"]["kwsc"]=.99
        self.assertEqual(policy(self.base,self.e,self.cfg)[0]["departments"],["kelectric","kwsc"])
    def test_cap(self):
        self.e["active"].update({"kwsc":.99,"ssgc":.99})
        self.assertTrue(policy(self.base,self.e,self.cfg)[0]["review"])
    def test_conflict(self):
        self.e["conflict"]=.99
        self.assertTrue(policy(self.base,self.e,self.cfg)[0]["review"])
    def test_no_review_rescue_by_default(self):
        p={**self.base,"departments":[],"review":True}
        self.assertEqual(policy(p,self.e,self.cfg)[0],p)
    def test_historical_suppression(self):
        p={**self.base,"departments":["kelectric","kwsc"]}
        self.e["excluded"]["kwsc"]=.99
        self.assertEqual(policy(p,self.e,self.cfg)[0]["departments"],["kelectric"])
    def test_no_remove_all(self):
        self.e["active"]={};self.e["excluded"]["kelectric"]=.99
        self.assertEqual(policy(self.base,self.e,self.cfg)[0],self.base)
    def test_oracle_ablation(self):
        t="transformer jal gaya";i=Issue("i0",0,len(t),t,"kelectric",State.ACTIVE,Relation.ROOT)
        g=Graph(t,(i,),"test")
        self.assertTrue(audit_route(g,.4,True).review)
        self.assertEqual(audit_route(g,.4,False).departments,("kelectric",))
    def test_review_label(self):
        self.assertTrue(is_correct({"review":True,"expected":["kelectric","kwsc","ssgc"]},{"review":True,"departments":[]}))
if __name__=="__main__":unittest.main(verbosity=2)
