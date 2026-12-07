import unittest,random
from collections import Counter
from generate_learning import old,annotate
from adaptive_train import TraceModel,allocate
from contracts import from_annotated,Partition
class Tests(unittest.TestCase):
    def test_training_trace(self):
        r=random.Random(51);rows=[]
        for i in range(40):
            q=annotate(old.sample(r,"train",old.BUCKETS[i%10]));q["id"]=str(i);rows.append(q)
        ec=sorted({"none",*(s["entity"] for r in rows for s in r["spans"] if "entity" in s)})
        fc=sorted({"none",*(s["fault"] for r in rows for s in r["spans"] if "fault" in s)})
        m=TraceModel(ec,fc);m.train(rows);g,p=m.predict_one(rows[0]["text"],"test")
        self.assertEqual(g.text,rows[0]["text"]);self.assertLessEqual(len(p.departments),2)
        self.assertEqual(m.count,40)
    def test_fresh_allocation(self):
        p=[{"id":str(i),"bucket":old.BUCKETS[i%10]} for i in range(1000)]
        used=set();r=random.Random(1)
        a,c=allocate(p,used,200,{"negated":100},r);b,d=allocate(p,used,200,{"negated":100},r)
        self.assertEqual(len(used),400);self.assertEqual(len({x["id"] for x in a+b}),400)
        self.assertGreater(c["negated"],c["single"])
if __name__=="__main__":unittest.main()
