import unittest
from collections import Counter
import random
import torch
from generate import sample,pair,BUCKETS
from run import ContextNet,NeuralRouter,train_batch,encode,SID,MAXLEN
class V49Tests(unittest.TestCase):
    def test_pair_targets_change(self):
        r=random.Random(7)
        for i in range(20):
            a,b=pair(r,i)
            self.assertTrue(a["expected"]!=b["expected"] or a["review"]!=b["review"])
            self.assertEqual(a["pair"],b["pair"])
    def test_alignment_all_partitions(self):
        r=random.Random(9)
        for split in ("train","cal","test"):
            for bucket in BUCKETS:
                for _ in range(3):
                    q=sample(r,split,bucket);ids,y,bd=encode(q["text"],q["spans"])
                    self.assertEqual(len(ids),len(y));self.assertLessEqual(len(ids),MAXLEN)
                    self.assertEqual(len(y),len(bd))
                    self.assertTrue(any(v!=SID["context"] for v in y))
    def test_trainable_model_and_routing_cap(self):
        torch.manual_seed(9);torch.set_num_threads(2);r=random.Random(10);rows=[]
        for i in range(4):rows.extend(pair(r,i))
        rows.extend(sample(r,"train",k) for k in BUCKETS)
        net=ContextNet();opt=torch.optim.AdamW(net.parameters(),lr=.001)
        loss,contrast,n=train_batch(net,opt,rows)
        self.assertTrue(loss>0);self.assertEqual(n,4)
        p=NeuralRouter(net).predict([q["text"] for q in rows])
        self.assertEqual(len(p),len(rows));self.assertTrue(all(len(q["departments"])<=2 for q in p))
if __name__=="__main__":unittest.main()
