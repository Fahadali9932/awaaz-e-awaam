import unittest
import numpy as np
from tagger import gold,tag_summary
class TestTagger(unittest.TestCase):
 def test_exact_offsets(self):
  r={"text":"gas band hai aur pani theek","spans":[{"start":0,"end":12,"status":"affirmed","department":"ssgc"},{"start":17,"end":27,"status":"resolved","department":"kwsc"}]}
  a,b=gold(r);self.assertEqual(a.tolist(),[1,1,1,0,3,3]);self.assertEqual(b.tolist(),[5,5,5,0,3,3])
 def test_consequence_not_active(self):
  role=np.eye(6)[[1,1,4,4,1,1]];dep=np.eye(7)[[1,1,3,3,6,6]]
  a,u=tag_summary(role,dep,.5,.5);self.assertEqual(a.tolist(),[True,False,False,False,False,True]);self.assertFalse(u)
 def test_duplicate_same_department_counts_once(self):
  role=np.eye(6)[[1,1,0,1,1]];dep=np.eye(7)[[3,3,0,3,3]]
  a,u=tag_summary(role,dep,.5,.5);self.assertEqual(a.sum(),1)
 def test_uncertainty_separate_from_active(self):
  role=np.eye(6)[[5,5,1,1]];dep=np.eye(7)[[0,0,4,4]]
  a,u=tag_summary(role,dep,.5,.5);self.assertTrue(u);self.assertEqual(a.sum(),1)
if __name__=="__main__":unittest.main()
