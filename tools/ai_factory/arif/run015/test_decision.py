import unittest
import numpy as np
from decision import decode,oracle_count
class TestDecision(unittest.TestCase):
 def inputs(self):
  p=np.array([[.92,.04,.71,.02,.02,.02,.08]])
  j=np.zeros((1,22));j[0,0]=.32;j[0,6:21]=.04;j[0,21]=.08
  c=np.array([[.01,.20,.78,.01]]);pair=np.zeros((1,15));pair[0,1]=1
  signals={"legacy":np.array([[True,False,False,False,False,False]]),"extract":np.array([[True,False,True,False,False,False]]),"legacy_review":np.array([False]),"extract_review":np.array([False]),"guards":np.zeros((1,21),bool)}
  cfg={"mode":"joint_mass","t":.5,"second":.4,"mass":.5,"third":.45,"review":.8,"count3":.5,"support":.25,"review_policy":"model"}
  return p,j,c,pair,signals,cfg
 def test_joint_mass_recovers_pair_when_individual_class_wins(self):
  p,r=decode(*self.inputs());self.assertEqual(p.tolist(),[[True,False,True,False,False,False]]);self.assertFalse(r[0])
 def test_three_supported_departments_are_never_truncated_into_auto(self):
  a=self.inputs();a[0][0,4]=.8;p,r=decode(*a);self.assertTrue(r[0]);self.assertEqual(p.sum(),3)
 def test_guard_enforced_even_if_review_head_confident(self):
  a=self.inputs();a[4]["guards"][0,7]=True;p,r=decode(*a);self.assertTrue(r[0])
 def test_review_head_separate_from_joint_confidence(self):
  a=self.inputs();a[0][0,6]=.9;p,r=decode(*a);self.assertTrue(r[0]);self.assertEqual(p.sum(),2)
 def test_oracle_only_decodes_known_cardinality(self):
  a=self.inputs();self.assertEqual(oracle_count(a[0],[2]).sum(),2)
 def test_legacy_recovery_does_not_replace_known_pair(self):
  a=self.inputs();a[4]["legacy"][0,2]=True;a[-1]["mode"]="legacy_recover";p,r=decode(*a);self.assertEqual(p.sum(),2)
if __name__=="__main__":unittest.main()
