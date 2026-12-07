import unittest
import importlib.util,sys
from pathlib import Path
spec=importlib.util.spec_from_file_location("v48_training",Path(__file__).with_name("train.py"))
module=importlib.util.module_from_spec(spec)
sys.modules[spec.name]=module
spec.loader.exec_module(module)
segment,makepart=module.segment,module.makepart
class ScopeTests(unittest.TestCase):
    def test_absence_is_active(self):
        p=makepart("bijli nahi aa rahi")
        self.assertEqual(p.rule,"unknown");self.assertTrue(p.fault);self.assertTrue(p.anchors["kelectric"])
    def test_denial(self):
        self.assertEqual(makepart("gas leak nahi hai").rule,"negated")
    def test_resolution(self):
        self.assertEqual(makepart("purani complaint thi ke gas band hai magar ab repair ho chuki").rule,"resolved")
    def test_independent(self):
        p=segment("transformer jal gaya. doosra independent kaam bhi note karein gutter choke hai")
        self.assertTrue(any(q.anchors["kelectric"] for q in p));self.assertTrue(any(q.anchors["kwsc"] for q in p))
    def test_historical_scope(self):
        p=segment("purana ticket is baare mein tha ke gas band thi, lekin ye ab resolve ho gaya hai. transformer jal gaya")
        self.assertTrue(any(q.rule=="resolved" for q in p));self.assertTrue(any(q.rule=="unknown" and q.anchors["kelectric"] for q in p))
    def test_consequence_scope(self):
        p=segment("bijli band hai. isi ki waja se ghar ki motor nahi chalti. kachra jama hai")
        self.assertTrue(any(q.rule=="consequence" for q in p));self.assertTrue(any(q.rule=="unknown" and q.anchors["sswmb"] for q in p))
if __name__=="__main__":unittest.main()
