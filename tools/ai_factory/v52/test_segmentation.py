import unittest
import numpy as np
from diagnose_components import measure,metrics
from segment import legacy,semantic,verify
from adaptive_train import tokens
class StubHead:
    def predict_proba(self,X):return np.tile([.9,.1],(len(X),1))
class StubHasher:
    def transform(self,X):return list(X)
class Stub:
    hasher=StubHasher()
    heads={"state":StubHead()}
class Tests(unittest.TestCase):
    def test_metric(self):
        m=metrics(measure([(0,3),(4,8)],[(0,3),(4,8)]))
        self.assertEqual(m["span_f1_pct"],100)
        self.assertEqual(m["boundary_f1_pct"],100)
    def test_partial(self):
        m=metrics(measure([(0,3),(4,8)],[(0,8)]))
        self.assertEqual(m["span_f1_pct"],0)
        self.assertEqual(m["boundary_f1_pct"],0)
    def test_geometry(self):
        for t in ("", "Transformer jal gaya aur gutter phat gaya", "gas ka masla pehle tha lekin ab theek hai; bijli band hai", "pani nahi aa raha. kachra jama hai", "sarak toot gayi\nstreet light band hai"):
            ms=tokens(t);p=np.full(len(ms),.7)
            for s in (legacy(ms,p),semantic(Stub(),t,ms,p)):verify(t,s)
    def test_no_overlap(self):
        with self.assertRaises(ValueError):verify("abcdefgh",[(0,4),(3,7)])
if __name__=="__main__":unittest.main(verbosity=2)
