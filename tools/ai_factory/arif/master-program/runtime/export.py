"""Export frozen neural networks for an offline Deno portability test; no training or deployment."""
import sys,json,time,hashlib
from pathlib import Path
import torch
from torch import nn
from safetensors.torch import load_file
sys.path.insert(0,str(Path(__file__).resolve().parent.parent/'targeted'))
from train import Decomposer,enc,infer,decision,read,load,sha
from student import Student,encode,outputs,choose,D
O=Path('runtime-verification');O.mkdir(exist_ok=True)
def write(name,x):(O/name).write_text(json.dumps(x,ensure_ascii=False,separators=(',',':'))+'\n')
class OriginalExport(nn.Module):
 def __init__(self,m):super().__init__();self.m=m
 def forward(self,w,ch):
  o=self.m(w,ch)
  return o['label'].sigmoid(),o['count'].softmax(-1),o['review'].sigmoid()
class CandidateExport(nn.Module):
 def __init__(self,m):super().__init__();self.m=m
 def forward(self,w,ch):
  o=self.m(w,ch)
  return o['label'].sigmoid(),o['count'].softmax(-1),o['review'].sigmoid(),o['compound'].sigmoid()
def export(m,name,outputs):
 args=(torch.ones((1,32),dtype=torch.long),torch.ones((1,32,12),dtype=torch.long))
 torch.onnx.export(m.eval(),args,str(O/name),input_names=['w','ch'],output_names=outputs,opset_version=17,dynamo=False,dynamic_axes={'w':{1:'length'},'ch':{1:'length'}})
def main():
 torch.set_num_threads(1)
 op=Path('frozen/student/independent-output/student.safetensors');cp=Path('frozen/final/final20k-output/dual-stage2.safetensors')
 assert sha(op)=='bc363ec82b6e5b65524eb9355dcd5a020f7568ba42240a99ac7571f958a91ab9'
 assert sha(cp)=='922fa9e086f45e3798158209448e2d4be12c2b92c2177e5d919587dffa1b5fb8'
 oc=load('frozen/student/independent-output/student-config.json');cc=load('frozen/final/final20k-output/config-stage2.json')
 r=load('frozen/final/final20k-output/report.json')
 assert not r['research_eligible']['stage2']
 a=Student(len(oc['vocab'])+2);a.load_state_dict(load_file(str(op)));a.eval()
 b=Decomposer(len(cc['vocab'])+2);b.load_state_dict(load_file(str(cp)));b.eval()
 export(OriginalExport(a),'original.onnx',['label','count','review'])
 export(CandidateExport(b),'candidate.onnx',['label','count','review','compound'])
 write('config.json',{'original':oc,'candidate':cc,'departments':D})
 # Deterministic representative subset of already frozen test sets, never train or recalibrate.
 groups={'direct':read('frozen/break/direct.jsonl'),'long_dual':read('frozen/final/final20k-input/test_dual.jsonl')[::10],'pattern':read('frozen/final/final20k-input/test_pattern.jsonl')[::5],'safety':read('frozen/stage2/safety.jsonl')}
 archive=load('frozen/final/final20k-output/predictions.json')
 fixtures=[]
 for group,rows in groups.items():
  for i,row in enumerate(rows):row.setdefault('id',group+'-'+str(i))
  archkey={'direct':'breakpattern130','long_dual':'fresh_dual','pattern':'fresh_pattern','safety':'safety'}[group]
  lookup={p['id']:p for p in archive[archkey]['stage2']}
  for row in rows:
   ea=encode(row,oc['vocab']);eb=enc(row,cc['vocab'])
   old=choose(outputs(a,[ea])[0],oc['policy']);p=infer(b,[eb])[0]
   result=decision(p,old,cc['policy'])
   assert result==lookup[row['id']],('Python replay mismatch',row['id'])
   fixtures.append({'group':group,'id':row['id'],'text':row['text'],'expected':row['expected'],'needs_review':row['needs_review'],'original_ids':ea['w'].tolist(),'candidate_ids':eb['w'].tolist(),'chars':eb['ch'].tolist(),'prediction':result,'raw':{k:p[k] for k in ['label','count','review','compound']}})
 write('fixtures.json',fixtures)
 write('research-gate.json',{'eligible':r['research_eligible']['stage2'],'blockers':r['blockers']['stage2'],'original_sha256':sha(op),'candidate_sha256':sha(cp)})
 print('PORT_EXPORT '+json.dumps({'fixtures':len(fixtures),'original_bytes':(O/'original.onnx').stat().st_size,'candidate_bytes':(O/'candidate.onnx').stat().st_size,'research_eligible':False}),flush=True)
if __name__=='__main__':main()
