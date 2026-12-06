"""Frozen model OOD evaluation; no model fitting or policy selection."""
import sys,json,collections,hashlib,time,functools
from pathlib import Path
import numpy as np
import torch
from safetensors.torch import load_file
sys.path.insert(0,str(Path(__file__).resolve().parent.parent/'targeted'))
from train import Decomposer,enc,infer,decision,correct,read,load,sha
import student
from student import Student,encode,outputs,choose,metrics,D
student.char_ids=functools.lru_cache(maxsize=50000)(student.char_ids)
O=Path('breakpattern-output')
def save(n,x):(O/(n+'.json')).write_text(json.dumps(x,indent=2,default=lambda x:x.item() if isinstance(x,np.generic) else str(x))+'\n')
def chunk(a,f,n=128):return [y for i in range(0,len(a),n) for y in f(a[i:i+n])]
def main():
 torch.set_num_threads(4)
 a=read(O/'direct.jsonl');manifest=load(O/'manifest.json')
 assert len(a)==manifest['n'] and sha(O/'direct.jsonl')==manifest['sha256']
 op=Path('frozen/student/independent-output/student.safetensors');tp=Path('frozen/targeted/targeted-output/decomposer.safetensors');lp=Path('frozen/long/long10k-output/long-decomposer.safetensors')
 oldsha=sha(op);targetsha=sha(tp);longsha=sha(lp)
 assert oldsha=='bc363ec82b6e5b65524eb9355dcd5a020f7568ba42240a99ac7571f958a91ab9'
 assert targetsha=='04d4d0c4abde9b96d67d2a7279efe3735216da233183643565bf1168c2234c8e'
 assert longsha==load('frozen/long/long10k-output/report.json')['new_sha256']
 oc=load('frozen/student/independent-output/student-config.json');tc=load('frozen/targeted/targeted-output/config.json');lc=load('frozen/long/long10k-output/config.json')
 orig=Student(len(oc['vocab'])+2);orig.load_state_dict(load_file(str(op)));orig.eval()
 target=Decomposer(len(tc['vocab'])+2);target.load_state_dict(load_file(str(tp)));target.eval()
 latest=Decomposer(len(lc['vocab'])+2);latest.load_state_dict(load_file(str(lp)));latest.eval()
 def base(z):return chunk(z,lambda r:[choose(p,oc['policy']) for p in outputs(orig,[encode(t,oc['vocab']) for t in r])])
 def pred(m,c,z,b):return [decision(p,o,c['policy']) for p,o in zip(chunk(z,lambda r:infer(m,[enc(t,c['vocab']) for t in r])),b)]
 replay=read('frozen/challenge/challenge.jsonl');b=base(replay)
 assert b==load('frozen/challenge/student-predictions.json')
 assert pred(target,tc,replay,b)==load('frozen/targeted/targeted-output/predictions.json')['challenge3000']
 assert pred(latest,lc,replay,b)==load('frozen/long/long10k-output/predictions.json')['challenge3000']
 print('BREAK_REPLAY '+json.dumps({'n':3000,'identical':True,'latest_sha256':longsha}),flush=True)
 b=base(a);t=pred(target,tc,a,b);l=pred(latest,lc,a,b);r=read(O/'run010.jsonl')
 models={'original':b,'targeted':t,'latest':l,'run010':r}
 by={k:{p['id']:p for p in v} for k,v in models.items()}
 def measure(z):
  return {k:metrics(z,[p[r['id']] for r in z]) for k,p in by.items()}
 def group(f):
  g=collections.defaultdict(list)
  for row in a:g[f(row)].append(row)
  return {k:measure(v) for k,v in sorted(g.items())}
 import re
 prof=re.compile(r'\b(madarchod|maderchod|bhenchod|bc|haramkhor\w*|haramzad\w*|chutiya|saale|saala)\b',re.I)
 report={'n':len(a),'overall':measure(a),'categories':group(lambda r:r['category']),'profanity':group(lambda r:'explicit_profanity' if prof.search(r['text']) else 'other'),'length':group(lambda r:'1-25' if len(r['text'].split())<=25 else '26-50' if len(r['text'].split())<=50 else '51-100' if len(r['text'].split())<=100 else '101-200'),'failures':[]}
 for row in a:
  x=by['latest'][row['id']]
  if not correct(row,x):
   report['failures'].append({'id':row['id'],'category':row['category'],'text':row['text'],'expected':row['expected'],'needs_review':row['needs_review'],'latest':x,'previous':by['targeted'][row['id']]})
 report.update(no_training=True,no_calibration=True,private_holdout_accessed=False,production_modified=False,sha256=longsha,limitations=manifest['limitations'])
 assert sha(op)==oldsha and sha(tp)==targetsha and sha(lp)==longsha
 save('report',report);save('predictions',models)
 print('BREAK_RESULT '+json.dumps({k:v for k,v in report.items() if k!='failures'}),flush=True)
 for x in report['failures'][:8]:print('BREAK_FAILURE '+json.dumps(x),flush=True)
if __name__=='__main__':main()
