import unittest
import numpy as np
from bench_common import labels,decide,metric,select
class TestSemanticContract(unittest.TestCase):
    def test_review_targets(self):
        self.assertEqual(labels([{"review":True,"expected":["kmc","kwsc","ssgc"]}]).tolist(),[[0,0,0,0,0,0,1]])
    def test_cap(self):
        self.assertTrue(decide(np.array([[.9,.9,.9,0,0,0,0]]),.5,.5)[0]["review"])
    def test_no_department(self):
        self.assertTrue(decide(np.zeros((1,7)),.5,.5)[0]["review"])
    def test_dual(self):
        self.assertEqual(decide(np.array([[.9,.9,0,0,0,0,0]]),.5,.5)[0]["departments"],["kelectric","kmc"])
    def test_false_review(self):
        r=[{"bucket":"single","expected":["kelectric"],"review":False}]
        m=metric(r,[{"departments":[],"review":True}])["all"]
        self.assertEqual(m["correct"],0);self.assertEqual(m["false_review"],1)
    def test_extra_department(self):
        r=[{"bucket":"single","expected":["kelectric"],"review":False}]
        m=metric(r,[{"departments":["kelectric","kmc"],"review":False}])["all"]
        self.assertEqual(m["accuracy"],0)
    def test_select(self):
        r=[{"bucket":"single","expected":["kelectric"],"review":False},{"bucket":"review_vague","expected":[],"review":True}]
        p=np.array([[.99,0,0,0,0,0,0],[0,0,0,0,0,0,.99]])
        self.assertEqual(select(r,p)["calibration"]["accuracy"],100)
if __name__=="__main__":unittest.main(verbosity=2)
