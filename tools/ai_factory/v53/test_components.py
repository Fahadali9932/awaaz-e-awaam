import unittest,random
import numpy as np
from components import token_labels,decode,BIO,Heads,items,focus_items,train_records,stable_proba
from adaptive_train import tokens
import importlib.util
from pathlib import Path
spec=importlib.util.spec_from_file_location("v53_generator",Path(__file__).with_name("generate.py"))
gen=importlib.util.module_from_spec(spec);spec.loader.exec_module(gen)
old,annotate,BUCKETS=gen.old,gen.annotate,gen.BUCKETS
class TestComponents(unittest.TestCase):
    def test_stable_probability(self):
        class Extreme:
            def decision_function(self,X):
                return np.array([[-1200.,-1201.,-1202.],[1000.,-1000.,-999.]])
        p=stable_proba(Extreme(),None)
        self.assertTrue(np.isfinite(p).all())
        np.testing.assert_allclose(p.sum(axis=1),[1.,1.])
        self.assertEqual(p.argmax(axis=1).tolist(),[0,0])
    def test_bio(self):
        t="gas band hai; gutter jam hai";ms=tokens(t)
        gold=[(0,12),(14,len(t))]
        y=token_labels(t,ms,gold);cls=["B","I","O"]
        p=np.array([[.98 if x==c else .01 for c in cls] for x in y])
        self.assertEqual(decode(ms,p,cls),gold)
    def test_legal_decode(self):
        t="gas band hai";ms=tokens(t)
        self.assertEqual(decode(ms,np.array([[.01,.98,.01],[.01,.98,.01],[.01,.98,.01]]),["B","I","O"]),[(0,len(t))])
    def test_small_fit(self):
        rng=random.Random(53);rs=[]
        for i in range(40):
            r=annotate(old.sample(rng,"train",BUCKETS[i%10]));r["id"]=str(i);rs.append(r)
        a=train_records(rs[:20]);b=train_records(rs[20:])
        bio=BIO();bio.fit(a);self.assertIsInstance(bio.spans(rs[-1]["text"]),list)
        h=Heads(a+b);h.fit("state",items(a,"state"))
        sel,info=focus_items(h,"state",b,20,rng)
        self.assertEqual(len(sel),20);self.assertEqual(info["selected"],20)
if __name__=="__main__":unittest.main(verbosity=2)
