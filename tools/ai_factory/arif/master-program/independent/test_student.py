import unittest,torch,numpy as np
from student import Student,encode,batch,choose,metrics,utf16,loss,weights
def fixture(text,labels,review,spans=None):
 return dict(id='test',text=text,expected=labels,needs_review=review,spans=spans or [],relations=[])
class Tests(unittest.TestCase):
 def test_utf16_span(self):
  t='🙂 bijli band'
  r=fixture(t,['kelectric'],False,[dict(id='s0',start=3,end=utf16(t),text='bijli band',status='affirmed',department='kelectric')])
  e=encode(r,{'bijli':2,'band':3})
  self.assertEqual(e['offsets'],[[0,2],[3,8],[9,13]])
  self.assertEqual(e['role'].tolist(),[0,1,1]);self.assertEqual(e['ev'][:,0].tolist(),[0,1,1])
 def test_never_route_more_than_two(self):
  p={'id':'a','label':[.9,.8,.7,.1,.1,.1],'count':[0,0,0,1,0,0,0],'review':0}
  for mode in ('count','threshold'):
   q=choose(p,dict(mode=mode,label_threshold=.5,review_threshold=.5))
   self.assertTrue(q['review']);self.assertEqual(len(q['predicted']),3)
 def test_no_truncation(self):
  with self.assertRaises(ValueError):encode(fixture('a '*513,[],True),{})
 def test_padding_invariance(self):
  torch.manual_seed(4);torch.set_num_threads(1);m=Student(4).eval()
  a=encode(fixture('bijli band',['kelectric'],False),{'bijli':2,'band':3});b=encode(fixture('a b c d e f g',[],True),{})
  x=batch([a]);y=batch([a,b])
  with torch.inference_mode():self.assertTrue(torch.allclose(m(x['w'],x['ch'])['label'][0],m(y['w'],y['ch'])['label'][0],atol=1e-5))
 def test_loss_backprop(self):
  t='bijli band';a=encode(fixture(t,['kelectric'],False,[dict(id='s0',start=0,end=len(t),text=t,status='affirmed',department='kelectric')]),{'bijli':2,'band':3})
  b=batch([a]);m=Student(4);z=loss(m(b['w'],b['ch']),b,weights([a]),True)
  self.assertTrue(torch.isfinite(z));z.backward();self.assertIsNotNone(m.queries.grad)
if __name__=='__main__':unittest.main()
