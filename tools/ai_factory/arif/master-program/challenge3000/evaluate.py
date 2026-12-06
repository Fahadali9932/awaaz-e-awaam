"""Evaluate archived exact model; no training/calibration/holdout access."""
import sys,json,hashlib,time,collections,statistics,math
from pathlib import Path
import numpy as np
import torch
from safetensors.torch import load_file
sys.path.insert(0,str(Path(__file__).resolve().parent.parent/'independent'))
from student import Student,encode,outputs,choose,metrics,D,CHAR,NG,MAX_TOKENS
P=Path("challenge-output");F=Path("frozen/student/independent-output")
def read(n):return [json.loads(s) for s in (P/(n+'.jsonl')).read_text().splitlines() if s.strip()]
def load(p):return json.loads(p.read_text())
def save(n,x):(P/(n+'.json')).write_text(json.dumps(x,indent=2,ensure_ascii=False)+'\n')
a=read('challenge');b=read('baseline');manifest=load(P/'manifest.json')
assert len(a)==len(b)==manifest['n']==3000
assert hashlib.sha256((P/'challenge.jsonl').read_bytes()).hexdigest()==manifest['sha256']
config=load(F/'student-config.json')
assert config['architecture']=='scratch-char-word-label-attention-v1' and config['seed']==17026
assert config['departments']==D and config['char_buckets']==CHAR and config['char_features']==NG and config['max_tokens']==MAX_TOKENS
vocab=config['vocab'];policy=config['policy']
torch.set_num_threads(4);m=Student(len(vocab)+2);m.load_state_dict(load_file(str(F/'student.safetensors')));m.eval()
# Verify model and frozen policy reproduce the earlier public validation predictions exactly.
v=[json.loads(s) for s in Path('frozen/stage2/validation.jsonl').read_text().splitlines() if s.strip()]
old=load(F/'predictions.json')['validation']
replay=[choose(q,policy) for q in outputs(m,[encode(r,vocab) for r in v])]
assert len(replay)==200 and replay==old,'frozen validation predictions did not replay'
print('CHALLENGE_REPLAY '+json.dumps({'n':200,'identical':True,'model_sha256':hashlib.sha256((F/'student.safetensors').read_bytes()).hexdigest(),'policy':policy}),flush=True)
encoded=[encode(r,vocab) for r in a]
p=[choose(q,policy) for q in outputs(m,encoded)]
bp={q['id']:q for q in b};pp={q['id']:q for q in p}
def measure(z):
 return {'candidate':metrics(z,[pp[r['id']] for r in z]),'baseline':metrics(z,[bp[r['id']] for r in z])}
def grouped(key):
 groups=collections.defaultdict(list)
 for r in a:groups[key(r)].append(r)
 return {k:measure(v) for k,v in sorted(groups.items())}
def band(r):
 n=len(r['text'].split());return '1-10' if n<=10 else '11-25' if n<=25 else '26-50' if n<=50 else '51-100' if n<=100 else '101-200'
def per_dept(pred):
 return {d:{'tp':sum(d in r['expected'] and d in pred[r['id']]['predicted'] for r in a),'fp':sum(d not in r['expected'] and d in pred[r['id']]['predicted'] for r in a),'fn':sum(d in r['expected'] and d not in pred[r['id']]['predicted'] for r in a)} for d in D}
def right(r,q):return q['review'] if r['needs_review'] else not q['review'] and set(q['predicted'])==set(r['expected'])
report={'n':3000,'overall':measure(a),'category':grouped(lambda r:r['category']),'style':grouped(lambda r:r['style']),'length':grouped(band),'pairs':{'+'.join(k):measure([r for r in a if r['category']=='dual' and tuple(r['expected'])==k]) for k in sorted({tuple(r['expected']) for r in a if r['category']=='dual'})},'departments':{'candidate':per_dept(pp),'baseline':per_dept(bp)},'model_replay_verified':True,'model_sha256':hashlib.sha256((F/'student.safetensors').read_bytes()).hexdigest(),'policy':policy,'dataset_sha256':manifest['sha256'],'private_holdout_accessed':False,'retrained':False,'production_modified':False,'limitations':manifest['limitations']}
report['paired']={'candidate_only_correct':sum(right(r,pp[r['id']]) and not right(r,bp[r['id']]) for r in a),'baseline_only_correct':sum(right(r,bp[r['id']]) and not right(r,pp[r['id']]) for r in a),'both_correct':sum(right(r,bp[r['id']]) and right(r,pp[r['id']]) for r in a)}
report['failures']=[]
for k in sorted({r['category'] for r in a}):
 bad=[r for r in a if r['category']==k and not right(r,pp[r['id']])]
 for r in bad[:2]:report['failures'].append({'id':r['id'],'category':k,'text':r['text'],'expected':r['expected'],'needs_review':r['needs_review'],'student':pp[r['id']],'baseline':bp[r['id']]})
torch.set_num_threads(1)
for r in a[:10]:choose(outputs(m,[encode(r,vocab)])[0],policy)
ts=[]
for r in a[::6]:
 t=time.perf_counter();choose(outputs(m,[encode(r,vocab)])[0],policy);ts.append((time.perf_counter()-t)*1000)
report['python_cpu_latency']={'n':len(ts),'mean_ms':statistics.mean(ts),'p95_ms':float(np.percentile(ts,95))}
save('report',report);save('student-predictions',p)
print('CHALLENGE_RESULT '+json.dumps({k:report[k] for k in ['n','overall','category','style','length','pairs','departments','paired','python_cpu_latency','model_replay_verified']},ensure_ascii=True),flush=True)
