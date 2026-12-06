"""Two-stage fine-tuning with immutable archived model, mixed replay and separate frozen evaluations."""
import sys,json,random,collections,time,hashlib,itertools,functools,copy
from pathlib import Path
import numpy as np
import torch
from torch.nn import functional as F
from torch import nn
from safetensors.torch import load_file,save_file
sys.path.insert(0,str(Path(__file__).resolve().parent.parent/'targeted'))
from train import Decomposer,enc,infer,decision,correct,read,load,sha,forward_batch,slice_metrics
import student
from student import Student,encode,norm,tokens,outputs,choose,metrics,D,batches
student.char_ids=functools.lru_cache(maxsize=50000)(student.char_ids)
P=Path('final20k-input');O=Path('final20k-output');O.mkdir(exist_ok=True)
SEED=2061226
def save(n,x):
 (O/(n+'.json')).write_text(json.dumps(x,indent=2,default=lambda x:x.item() if isinstance(x,np.generic) else str(x))+'\n')
def chunk(a,f,n=128):return [y for i in range(0,len(a),n) for y in f(a[i:i+n])]
def rowset(path,n):
 a=read(path)
 for i,r in enumerate(a):r.setdefault('id',n+'-'+str(i))
 return a
def train(model,data,stage,lr,epochs=8):
 opt=torch.optim.AdamW(model.parameters(),lr=lr,weight_decay=.012);rng=random.Random(SEED+stage);hist=[]
 for e in range(epochs):
  model.train();losses=[];t=time.monotonic()
  for xs in batches(data,64,rng):
   b,o=forward_batch(model,xs);mask=o['mask']&b['annotated'][:,None]
   if not mask.any():raise RuntimeError('missing annotation')
   # Preserve token evidence and count/review supervision even during dual specialization.
   l=F.binary_cross_entropy_with_logits(o['label'],b['y'])+F.cross_entropy(o['role'].reshape(-1,6),b['role'].reshape(-1),weight=torch.tensor([.6,1.,1.8,1.8,1.5,2.]),ignore_index=-100)+1.1*F.binary_cross_entropy_with_logits(o['ev'][mask],b['ev'][mask],pos_weight=torch.full((6,),3.))+.65*F.cross_entropy(o['count'],b['count'])+.75*F.binary_cross_entropy_with_logits(o['review'],b['review'],pos_weight=torch.tensor(1.5))+.4*F.binary_cross_entropy_with_logits(o['compound'],torch.tensor([x['compound'] for x in xs]))
   if not torch.isfinite(l):raise RuntimeError('nonfinite loss')
   opt.zero_grad();l.backward();nn.utils.clip_grad_norm_(model.parameters(),2);opt.step();losses.append(float(l.detach()))
  if e in (3,5):
   for g in opt.param_groups:g['lr']*=.6
  h={'stage':stage,'epoch':e+1,'loss':float(np.mean(losses)),'seconds':time.monotonic()-t};hist.append(h);print('FINAL20K_EPOCH '+json.dumps(h),flush=True)
 save('history-stage'+str(stage),hist)
def main():
 start=time.monotonic();random.seed(SEED);np.random.seed(SEED);torch.manual_seed(SEED);torch.set_num_threads(4)
 man=load(P/'manifest.json')
 for n,h in man['hashes'].items():assert sha(P/(n+'.jsonl'))==h
 origp=Path('frozen/student/independent-output/student.safetensors');oldp=Path('frozen/long/long10k-output/long-decomposer.safetensors')
 osh=sha(origp);lsh=sha(oldp)
 assert osh=='bc363ec82b6e5b65524eb9355dcd5a020f7568ba42240a99ac7571f958a91ab9'
 assert lsh=='2ba2a60b43c725fc850064d11648a1fc605687e0b624c43a108636c00b3af4f9'
 oc=load('frozen/student/independent-output/student-config.json');lc=load('frozen/long/long10k-output/config.json')
 orig=Student(len(oc['vocab'])+2);orig.load_state_dict(load_file(str(origp)));orig.eval()
 prev=Decomposer(len(lc['vocab'])+2);prev.load_state_dict(load_file(str(oldp)));prev.eval()
 for m in (orig,prev):
  for p in m.parameters():p.requires_grad=False
 def base(a):return chunk(a,lambda z:[choose(p,oc['policy']) for p in outputs(orig,[encode(r,oc['vocab']) for r in z])])
 def raw(model,v,a):return chunk(a,lambda z:infer(model,[enc(r,v) for r in z]))
 def predict(model,v,cfg,a,b):return [decision(x,y,cfg) for x,y in zip(raw(model,v,a),b)]
 def previous(a,b):return predict(prev,lc['vocab'],lc['policy'],a,b)
 challenge=rowset('frozen/challenge/challenge.jsonl','challenge')
 b=base(challenge)
 assert b==load('frozen/challenge/student-predictions.json')
 assert previous(challenge,b)==load('frozen/long/long10k-output/predictions.json')['challenge3000']
 print('FINAL20K_REPLAY '+json.dumps({'n':len(challenge),'identical':True,'latest_sha256':lsh}),flush=True)
 pattern=read(P/'train_pattern.jsonl');dual=read(P/'train_dual.jsonl');short=read('targeted-input/train.jsonl')
 assert len(pattern)==10000 and len(dual)==10000 and len(short)==7800
 cp=read(P/'calibration_pattern.jsonl');cd=read(P/'calibration_dual.jsonl');cs=read('targeted-input/calibration.jsonl')
 assert len(cp)==len(cd)==1000 and len(cs)==800
 cal=cp+cd+cs
 # Grow the existing vocabulary without changing any prior token ID. Warm start the trained long checkpoint.
 vocab=dict(lc['vocab']);assert sorted(vocab.values())==list(range(2,len(vocab)+2))
 freq=collections.Counter(norm(m.group()) for r in pattern+dual+short for m in tokens(r['text']))
 for w,n in sorted(freq.items(),key=lambda x:(-x[1],x[0])):
  if len(vocab)>=16000:break
  if w not in vocab:vocab[w]=len(vocab)+2
 model=Decomposer(len(vocab)+2);initial=prev.state_dict()
 with torch.no_grad():
  for k,v in model.state_dict().items():
   if k=='word.weight':v[:initial[k].shape[0]].copy_(initial[k])
   else:v.copy_(initial[k])
 # No holdout or previous evaluation examples in either training stage.
 cache={}
 def encoded(a):
  return [cache.setdefault(r['id'],enc(r,vocab)) if r['id'] not in cache else cache[r['id']] for r in a]
 assert len({r['id'] for r in pattern+dual+short})==27800
 train(model,encoded(pattern+short),1,.00065)
 s1=Decomposer(len(vocab)+2);s1.load_state_dict(model.state_dict());s1.eval()
 save_file(s1.state_dict(),str(O/'pattern-stage1.safetensors'))
 s1hash=sha(O/'pattern-stage1.safetensors')
 # Train every one of the 10k new normal long dual examples. Replay 5k pattern rows
 # stratified by category and 1800 earlier short rows so "always predict two" is not optimal.
 rng=random.Random(SEED+2);groups=collections.defaultdict(list)
 for r in pattern:groups[r['category']].append(r)
 mixed=[r for k,a in sorted(groups.items()) for r in rng.sample(a,len(a)//2)]
 assert len(mixed)==5000
 short_replay=rng.sample(short,1800)
 train(model,encoded(dual+mixed+short_replay),2,.00040)
 s2=Decomposer(len(vocab)+2);s2.load_state_dict(model.state_dict());s2.eval()
 save_file(s2.state_dict(),str(O/'dual-stage2.safetensors'))
 s2hash=sha(O/'dual-stage2.safetensors')
 cb=base(cal);oldc=previous(cal,cb)
 old_s=slice_metrics(cs,cb[2000:]);old_m=metrics(cp,oldc[:1000]);old_d=metrics(cd,oldc[1000:2000])
 def select(m,stage):
  p=raw(m,vocab,cal);trials=[]
  for mode,lt,rv,gate in itertools.product(['count','threshold'],[.35,.5,.65],[.15,.25,.4,.55,.7,.85],[0.,.35,.6,.85]):
   if mode=='count' and lt!=.5:continue
   cfg=dict(mode=mode,label=lt,review=rv,gate=gate);q=[decision(x,y,cfg) for x,y in zip(p,cb)]
   a=metrics(cp,q[:1000]);d=metrics(cd,q[1000:2000]);s=slice_metrics(cs,q[2000:])
   protected=all(s[k]['exact']>=old_s[k]['exact']-1e-9 and s[k]['routing']>=old_s[k]['routing']-1e-9 for k in ('single','same_department'))
   safety=a['review_safety']>=.95
   coverage=a['coverage']>=.90 and d['coverage']>=.95
   trials.append(dict(cfg=cfg,pattern=a,dual=d,protected=protected,safety=safety,coverage=coverage,feasible=protected and safety and coverage))
  pool=[x for x in trials if x['feasible']] or [x for x in trials if x['protected'] and x['safety']] or trials
  # Both stages use the same priority: useful routing on BOTH sets, not exact sets alone.
  best=max(pool,key=lambda x:(x['safety'],min(x['pattern']['routing'],x['dual']['routing']),.5*x['pattern']['routing']+.5*x['dual']['routing'],x['protected'],x['dual']['exact']))
  save('calibration-stage'+str(stage),{'selected':best,'trials':trials,'previous_pattern':old_m,'previous_dual':old_d,'original_short':old_s})
  return best
 c1=select(s1,1);c2=select(s2,2)
 for k,c,h in [(1,c1,s1hash),(2,c2,s2hash)]:
  save('config-stage'+str(k),dict(vocab=vocab,policy=c['cfg'],model_sha256=h,original_sha256=osh,warm_start_sha256=lsh,seed=SEED,architecture='targeted-role-evidence-decomposer-v1',departments=D))
 # Freeze checkpoint + policy before any new evaluation, never recalibrate against results.
 models={}
 for k,fn,cfg in [(1,'pattern-stage1.safetensors',c1['cfg']),(2,'dual-stage2.safetensors',c2['cfg'])]:
  m=Decomposer(len(vocab)+2);m.load_state_dict(load_file(str(O/fn)));m.eval();models['stage'+str(k)]=(m,cfg)
 sets={'fresh_pattern':rowset(P/'test_pattern.jsonl','fresh_pattern'),'fresh_dual':rowset(P/'test_dual.jsonl','fresh_dual'),'breakpattern130':rowset('frozen/break/direct.jsonl','breakpattern'),'long10000':rowset('frozen/long/long10k-input/test.jsonl','long10000'),'challenge3000':challenge,'targeted_fresh':rowset('frozen/targeted/targeted-input/fresh.jsonl','targeted_fresh'),'development':rowset('frozen/stage2/validation.jsonl','development'),'safety':rowset('frozen/stage2/safety.jsonl','safety'),'historical':rowset('frozen/run010/historical.jsonl','historical'),'legacy_fresh':rowset('frozen/run010/fresh.jsonl','legacy_fresh'),'legacy_safety':rowset('frozen/run010/safety.jsonl','legacy_safety')}
 reports={};predictions={}
 for n,a in sets.items():
  b=base(a);pr=previous(a,b)
  preds={'original':b,'previous':pr}
  for k,(m,cfg) in models.items():preds[k]=predict(m,vocab,cfg,a,b)
  reports[n]={k:{'overall':metrics(a,p),'categories':slice_metrics(a,p)} for k,p in preds.items()}
  if n=='fresh_dual':
   pairs=collections.defaultdict(list)
   for r in a:pairs['+'.join(r['expected'])].append(r)
   for k,p in preds.items():
    lookup={x['id']:x for x in p}
    reports[n][k]['pairs']={key:metrics(v,[lookup[r['id']] for r in v]) for key,v in sorted(pairs.items())}
  predictions[n]=preds
  print('FINAL20K_METRIC '+n+' '+json.dumps(reports[n],separators=(',',':')),flush=True)
 save('predictions',predictions)
 torch.set_num_threads(1);latency={}
 for k,(m,cfg) in models.items():
  times=[]
  for r in sets['fresh_dual'][::5]:
   t=time.perf_counter();predict(m,vocab,cfg,[r],base([r]));times.append((time.perf_counter()-t)*1000)
  latency[k]={'n':len(times),'mean_ms':float(np.mean(times)),'p95_ms':float(np.percentile(times,95))}
 blockers={}
 for k,c in [('stage1',c1),('stage2',c2)]:
  x=[]
  if not c['feasible']:x.append('calibration gates unmet')
  for n in ['fresh_pattern','fresh_dual','breakpattern130','long10000','challenge3000','targeted_fresh','historical','legacy_fresh','legacy_safety','safety']:
   r=reports[n]
   if r[k]['overall']['routing']<r['previous']['overall']['routing']-1e-9:x.append(n+' routing regression vs previous')
  for cat in ('single','same_department'):
   for m in ('exact','routing'):
    if reports['challenge3000'][k]['categories'][cat][m]<reports['challenge3000']['original']['categories'][cat][m]-1e-9:x.append('protected '+cat+' '+m+' regression')
  d=reports['fresh_dual'][k]['overall'];p=reports['fresh_pattern'][k]['overall']
  if d['exact']<.90 or d['routing']<.90:x.append('fresh dual below 90% exact or routing')
  if p['review_safety']<1 or reports['safety'][k]['overall']['unsafe_auto']>0:x.append('mandatory-review target not met')
  if latency[k]['mean_ms']>=5 or latency[k]['p95_ms']>=10:x.append('Python long CPU latency budget')
  if k=='stage2' and d['routing']<reports['fresh_dual']['stage1']['overall']['routing']-1e-9:x.append('dual specialization worsened fresh dual routing')
  blockers[k]=x
 assert sha(origp)==osh and sha(oldp)==lsh and sha(O/'pattern-stage1.safetensors')==s1hash and sha(O/'dual-stage2.safetensors')==s2hash
 report=dict(status='evaluated',training={'stage1_new_pattern':10000,'stage1_short_replay':7800,'stage2_new_dual':10000,'stage2_pattern_replay':5000,'stage2_short_replay':1800},calibration_n=len(cal),fresh_test_n=2000,metrics=reports,blockers=blockers,research_eligible={k:not v for k,v in blockers.items()},latency=latency,original_sha256=osh,previous_sha256=lsh,stage1_sha256=s1hash,stage2_sha256=s2hash,private_holdout_accessed=False,production_modified=False,elapsed_seconds=time.monotonic()-start,limitations='Synthetic compositions, held-out source banks but no human data. Two sequential checkpoints; not a guarantee of 100% or real-world routing.')
 save('report',report)
 print('FINAL20K_RESULT '+json.dumps({k:v for k,v in report.items() if k!='metrics'}),flush=True)
if __name__=='__main__':main()
