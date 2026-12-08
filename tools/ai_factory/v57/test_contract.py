import unittest
from common import *
class ContractTests(unittest.TestCase):
    def test_routes(self):
        self.assertEqual(len(ROUTES),22)
        self.assertEqual(len(set(ROUTES)),22)
        self.assertTrue(all(len(x)<=2 for x in ROUTES))
    def test_force(self):
        r=[{"bucket":"single","expected":["kelectric"],"review":False}]
        p=np.array([[.1,.9,.1,.1,.1,.1]])
        self.assertEqual(forced(r,p)["metrics"]["all"]["accuracy"],0.)
    def test_reject_all_review(self):
        r=[{"bucket":"single","expected":["kelectric"],"review":False},{"bucket":"review_vague","expected":[],"review":True}]
        p=np.zeros((2,22));p[:,21]=1
        self.assertFalse(policy(r,p)["eligible"])
    def test_reject_wrong_route(self):
        r=[{"bucket":"single","expected":["kelectric"],"review":False},{"bucket":"review_vague","expected":[],"review":True}]
        p=np.zeros((2,22));p[0,1]=1;p[1,21]=1
        self.assertFalse(policy(r,p)["eligible"])
    def test_good_policy(self):
        r=[{"bucket":"single","expected":["kelectric"],"review":False},{"bucket":"review_vague","expected":[],"review":True}]
        p=np.zeros((2,22));p[0,0]=1;p[1,21]=1
        self.assertTrue(policy(r,p)["eligible"])
    def test_route_cap(self):
        self.assertTrue(all(len(r["departments"])<=2 for r in routes(np.eye(22))))
    def test_target(self):
        self.assertEqual(target({"review":True,"expected":["kelectric","kwsc","kmc"]}),21)
if __name__=="__main__":unittest.main(verbosity=2)
