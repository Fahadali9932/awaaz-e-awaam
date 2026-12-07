import json,unittest
from router import clauses,Router
from pathlib import Path

class ClauseTests(unittest.TestCase):
    def test_power_absence_active(self):
        result=clauses("ghar me bijli nahi aa rahi")
        self.assertEqual(result[0].state,"active")
        self.assertTrue(result[0].anchors["kelectric"])
    def test_negation(self):
        self.assertEqual(clauses("gas leak nahi hai")[0].state,"negated")
    def test_resolution(self):
        self.assertEqual(clauses("pani ka masla ab theek ho chuka hai")[0].state,"resolved")
    def test_causal(self):
        c=clauses("bijli band hai. isi ki wajah se motor nahi chal rahi")
        self.assertEqual([x.state for x in c],["active","consequence"])
    def test_independent(self):
        c=clauses("transformer jal gaya. gutter choke hai")
        self.assertEqual(len(c),2)
        self.assertTrue(c[0].anchors["kelectric"])
        self.assertTrue(c[1].anchors["kwsc"])
    def test_road_landmark(self):
        self.assertFalse(clauses("road par gas ki pipe leak hai")[0].anchors["kmc"])
    def test_municipal_lamp(self):
        c=clauses("street light toot gayi")[0]
        self.assertTrue(c.anchors["kmc"])
        self.assertFalse(c.anchors["kelectric"])
    def test_utility_meter(self):
        c=clauses("gas meter leak hai")[0]
        self.assertTrue(c.anchors["ssgc"])
        self.assertFalse(c.anchors["kelectric"])
    def test_authored_schema(self):
        rows=[json.loads(l) for l in Path(__file__).with_name("authored_holdout.jsonl").read_text().splitlines()]
        self.assertEqual(len(rows),83)
        self.assertEqual(len(set(r["id"] for r in rows)),83)
        self.assertTrue(all(r["review"] or 1<=len(r["expected"])<=2 for r in rows))
if __name__=="__main__":unittest.main()
