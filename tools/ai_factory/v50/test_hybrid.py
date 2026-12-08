import unittest,random
import numpy as np
from generate import CAT,META,old
from run import Hybrid,ctx
class Tests(unittest.TestCase):
    def test_catalog_disjoint(self):
        for d in CAT:
            sets=[{(v["asset"],v["fault"]) for v in META[d][s]} for s in ("train","cal","test")]
            self.assertTrue(all(sets));self.assertFalse(sets[0]&sets[1] or sets[0]&sets[2] or sets[1]&sets[2])
    def test_samples(self):
        r=random.Random(50)
        for s in ("train","cal","test"):
            for k in old.BUCKETS:
                q=old.sample(r,s,k)
                self.assertTrue(q["text"]);self.assertTrue(q["review"] or 1<=len(q["expected"])<=2)
    def test_cap(self):
        h=Hybrid(None,None,None,None,{"fresh_mode":"none","risk":.85,"rescue":.1,"neural":False,"token":.6,"neural_review":.7,"agree_risk":.98})
        a={"departments":["kelectric"],"candidates":["kelectric"],"review":False}
        b={"departments":[],"candidates":["kelectric","kmc","kwsc"],"review":True}
        p=h.decide(([a],[b],np.array([.05]),(np.zeros((1,6)),np.zeros((1,7)))))[0]
        self.assertTrue(p["review"]);self.assertFalse(p["departments"])
    def test_context_features(self):
        self.assertEqual(ctx("main is dawe ko tasleem nahi karta ke bijli band hai")[0],1)
        self.assertEqual(ctx("bijli nahi aa rahi")[0],0)
if __name__=="__main__":unittest.main()
