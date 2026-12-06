"""Long narrative experiment: 10k new training, 10k disjoint test, replay previous training only."""
import sys,json,random,collections,time,hashlib,itertools,functools
from pathlib import Path
import numpy as np
import torch
from safetensors.torch import load_file,save_file
sys.path.insert(0,str(Path(__file__).resolve().parent.parent/'targeted'))
from train import Decomposer,enc,learn,infer,decision,correct,slice_metrics,read,load,sha
import student
from student import Student,encode,norm,tokens,outputs,choose,metrics,D
student.char_ids=functools.lru_cache(maxsize=50000)(student.char_ids)
O=Path('long10k-output');O.mkdir(exist_ok=True)
P=Path('long10k-input');SEED=206026
def save(n,x):
 (O/(n+'.json')).write_text(json.dumps(x,indent=2,default=lambda x:x.item() if isinstance(x,np.generic) else str(x))+'\n')
def chunked(a,f,n=128):
 return [y for i in range(0,len(a),n) for y in f(a[i:i+n])]
def rowset(path,n):
 a=read(path)
 for i,r in enumerate(a):r.setdefault('id',n+'-'+str(i))
 return a
def main():
 start=time.monotonic();random.seed(SEED);np.random.seed(SEED);torch.manual_seed(SEED);torch.set_num_threads(4)
 manifest=load(P/'manifest.json')
 assert all(sha(P/(n+'.jsonl'))==manifest['hashes'][n] for n in ['train','calibration','test'])
 original=Path('frozen/student/independent-output/student.safetensors')
 original_sha=sha(original);assert original_sha=='bc363ec82b6e5b65524eb9355dcd5a020f7568ba42240a99ac7571f958a91ab9'
 oc=load('frozen/student/independent-output/student-config.json');ov=oc['vocab'];op=oc['policy']
 orig=Student(len(ov)+2);orig.load_state_dict(load_file(str(original)));orig.eval()
 target=Path('frozen/targeted/targeted-output/decomposer.safetensors');target_sha=sha(target)
 oldconf=load('frozen/targeted/targeted-output/config.json');tv=oldconf['vocab'];tp=oldconf['policy']
 previous=Decomposer(len(tv)+2);previous.load_state_dict(load_file(str(target)));previous.eval()
 for m in (orig,previous):
  for p in m.parameters():p.requires_grad=False
 def base(a):return chunked(a,lambda z:[choose(p,op) for p in outputs(orig,[encode(r,ov) for r in z])])
 def prev(a,b):return [decision(x,y,tp) for x,y in zip(chunked(a,lambda z:infer(previous,[enc(r,tv) for r in z])),b)]
 regression=rowset('frozen/challenge/challenge.jsonl','challenge')
 b=base(regression)
 assert b==load('frozen/challenge/student-predictions.json'),'frozen original replay mismatch'
 assert prev(regression,b)==load('frozen/targeted/targeted-output/predictions.json')['challenge3000'],'frozen targeted replay mismatch'
 print('LONG10K_REPLAY '+json.dumps({'original_sha256':original_sha,'targeted_sha256':target_sha,'n':3000,'identical':True}),flush=True)
 long=read(P/'train.jsonl');replay=read('targeted-input/train.jsonl')
 cal_long=read(P/'calibration.jsonl');cal_short=read('targeted-input/calibration.jsonl')
 assert len(long)==10000 and len(replay)==7800 and len(cal_long)==1000 and len(cal_short)==800
 raw=long+replay;cal=cal_long+cal_short
 freq=collections.Counter(norm(m.group()) for r in raw for m in tokens(r['text']))
 vocab={w:i+2 for i,(w,n) in enumerate(sorted(freq.items(),key=lambda x:(-x[1],x[0]))[:16000])}
 model=Decomposer(len(vocab)+2)
 # Same architecture, new vocabulary, fresh weights. No external teacher.
 learn(model,[enc(r,vocab) for r in raw])
 # Fixed grid only on calibration; test and old regression never select policy.
 calp=chunked(cal,lambda a:infer(model,[enc(r,vocab) for r in a]));calb=base(cal);calprev=prev(cal,calb)
 original_s=slice_metrics(cal_short,calb[1000:])
 prior_m=metrics(cal_long,calprev[:1000]);trials=[]
 for mode,lt,rv,gate in itertools.product(['count','threshold'],[.35,.5,.65],[.15,.25,.4,.55,.7,.85],[0.,.35,.6,.85]):
  if mode=='count' and lt!=.5:continue
  cfg=dict(mode=mode,label=lt,review=rv,gate=gate)
  q=[decision(x,y,cfg) for x,y in zip(calp,calb)]
  m=metrics(cal_long,q[:1000]);sm=slice_metrics(cal_short,q[1000:])
  protected=all(sm[k]['exact']>=original_s[k]['exact']-1e-9 and sm[k]['routing']>=original_s[k]['routing']-1e-9 for k in ['single','same_department'])
  safety=m['review_safety']>=.95
  coverage=m['coverage']>=prior_m['coverage']-1e-9
  trials.append(dict(cfg=cfg,long=m,protected=protected,safety=safety,coverage=coverage,feasible=protected and safety and coverage))
 pool=[x for x in trials if x['feasible']] or [x for x in trials if x['protected'] and x['safety']] or trials
 best=max(pool,key=lambda x:(x['safety'],x['long']['routing'],x['long']['dual'],x['protected'],x['long']['exact']))
 cfg=best['cfg'];save('calibration',dict(selected=best,trials=trials,prior_long=prior_m,original_short_slices=original_s))
 save_file(model.state_dict(),str(O/'long-decomposer.safetensors'));save('config',dict(architecture='targeted-role-evidence-decomposer-v1',vocab=vocab,policy=cfg,original_sha256=original_sha,seed=SEED,departments=D,training_long=10000,replay_training=7800))
 frozen=Decomposer(len(vocab)+2);frozen.load_state_dict(load_file(str(O/'long-decomposer.safetensors')));frozen.eval()
 assert [decision(x,y,cfg) for x,y in zip(infer(frozen,[enc(r,vocab) for r in cal[:16]]),calb[:16])]==[decision(x,y,cfg) for x,y in zip(calp[:16],calb[:16])]
 datasets={'long_test':rowset(P/'test.jsonl','long_test'),'challenge3000':regression,'targeted_fresh':rowset('frozen/targeted/targeted-input/fresh.jsonl','targeted_fresh'),'development':rowset('frozen/stage2/validation.jsonl','dev'),'safety':rowset('frozen/stage2/safety.jsonl','safety'),'historical':rowset('frozen/run010/historical.jsonl','historical'),'legacy_fresh':rowset('frozen/run010/fresh.jsonl','legacy_fresh'),'legacy_safety':rowset('frozen/run010/safety.jsonl','legacy_safety')}
 assert len(datasets['long_test'])==10000
 reports={};preds={}
 for n,a in datasets.items():
  b=base(a);pr=prev(a,b)
  rawp=chunked(a,lambda z:infer(frozen,[enc(r,vocab) for r in z]))
  q=[decision(x,y,cfg) for x,y in zip(rawp,b)]
  reports[n]={'candidate':metrics(a,q),'previous':metrics(a,pr),'original':metrics(a,b),'slices':slice_metrics(a,q),'previous_slices':slice_metrics(a,pr),'original_slices':slice_metrics(a,b)}
  preds[n]=q
  if n=='long_test':
   groups=collections.defaultdict(list)
   for r in a:groups[str(len(r['expected']))].append(r)
   lookup={x['id']:x for x in q};pl={x['id']:x for x in pr};ol={x['id']:x for x in b}
   reports[n]['by_active_count']={k:{'candidate':metrics(v,[lookup[r['id']] for r in v]),'previous':metrics(v,[pl[r['id']] for r in v]),'original':metrics(v,[ol[r['id']] for r in v])} for k,v in sorted(groups.items())}
   pairs=collections.defaultdict(list)
   for r in a:
    if r['category']=='dual':pairs['+'.join(r['expected'])].append(r)
   reports[n]['pairs']={k:metrics(v,[lookup[r['id']] for r in v]) for k,v in sorted(pairs.items())}
   reports[n]['role_f1']={}
   # Token role evaluation, using held-out offsets, not generated explanations.
   gold=[];pred=[]
   for r,p in zip(a,rawp):gold.extend(enc(r,vocab)['role'].tolist());pred.extend(p['roles'])
   for i,k in enumerate(student.ROLES):
    t=sum(g==i and p==i for g,p in zip(gold,pred));f=sum(g!=i and p==i for g,p in zip(gold,pred));z=sum(g==i and p!=i for g,p in zip(gold,pred))
    reports[n]['role_f1'][k]={'support':t+z,'f1':2*t/max(1,2*t+f+z)}
  print('LONG10K_METRIC '+n+' '+json.dumps({k:reports[n][k] for k in ['candidate','previous','original','slices','previous_slices','original_slices']},separators=(',',':')),flush=True)
 save('predictions',preds)
 torch.set_num_threads(1);times=[];a=datasets['long_test']
 for r in a[:10]:decision(infer(frozen,[enc(r,vocab)])[0],base([r])[0],cfg)
 for r in a[::20]:
  t=time.perf_counter();decision(infer(frozen,[enc(r,vocab)])[0],base([r])[0],cfg);times.append((time.perf_counter()-t)*1000)
 size=sum(p.stat().st_size for p in [original,Path('frozen/student/independent-output/student-config.json'),O/'long-decomposer.safetensors',O/'config.json'])
 blockers=[]
 if not best['feasible']:blockers.append('calibration constraints unmet')
 l=reports['long_test'];c=l['candidate'];p=l['previous']
 if c['routing']<=p['routing']:blockers.append('long correct routing no gain')
 if c['review_safety']<.95:blockers.append('long review sensitivity <95%')
 if c['unsafe_auto']>0:blockers.append('long safety target not met')
 for k in ['dual','causal_only','causal_plus_independent','negated','resolved']:
  if l['slices'][k]['exact']<l['previous_slices'][k]['exact']-1e-9:blockers.append('long '+k+' regression')
 ch=reports['challenge3000']
 for k in ['single','same_department']:
  for metric in ['exact','routing']:
   if ch['slices'][k][metric]<ch['original_slices'][k][metric]-1e-9:blockers.append('protected '+k+' '+metric+' regression')
 for n in ['historical','legacy_fresh','safety','legacy_safety','targeted_fresh']:
  if reports[n]['candidate']['routing']<max(reports[n]['original']['routing'],reports[n]['previous']['routing'])-1e-9:blockers.append(n+' routing regression')
 if reports['safety']['candidate']['unsafe_auto']>0:blockers.append('dedicated safety target not met')
 latency=dict(n=len(times),mean_ms=float(np.mean(times)),p95_ms=float(np.percentile(times,95)))
 if latency['mean_ms']>=5 or latency['p95_ms']>=10:blockers.append('long Python CPU latency budget')
 if size>20*1024**2:blockers.append('combined artifact size budget')
 assert sha(original)==original_sha and sha(target)==target_sha
 report=dict(status='evaluated',research_eligible=not blockers,blockers=blockers,train_long=10000,replay_train=7800,calibration_long=1000,replay_calibration=800,test_long=10000,metrics=reports,selected_policy=best,latency=latency,combined_bytes=size,original_sha256=original_sha,targeted_sha256=target_sha,new_sha256=sha(O/'long-decomposer.safetensors'),private_holdout_accessed=False,production_modified=False,external_teacher_used=False,elapsed_seconds=time.monotonic()-start,limitations='Synthetic compositions, not human performance. Calibration constraints may fail; candidate rejected if any blocker. Python CPU latency, not Edge measurement.')
 save('report',report)
 print('LONG10K_RESULT '+json.dumps({k:report[k] for k in ['status','research_eligible','blockers','train_long','replay_train','test_long','latency','combined_bytes','elapsed_seconds']}),flush=True)
if __name__=='__main__':main()
