"""Train a separate learned evidence decomposer; original student weights immutable."""
import sys,json,random,collections,math,time,hashlib,itertools
from pathlib import Path
import numpy as np
import torch
from torch import nn
from torch.nn import functional as F
from safetensors.torch import load_file,save_file
sys.path.insert(0,str(Path(__file__).resolve().parent.parent/'independent'))
from student import Student,Block,encode,batch,batches,norm,tokens,outputs,choose,metrics,D,ROLES,CHAR,NG
P=Path('targeted-input');O=Path('targeted-output');O.mkdir(exist_ok=True)
SEED=186026
def read(p):return [json.loads(s) for s in Path(p).read_text().splitlines() if s.strip()]
def load(p):return json.loads(Path(p).read_text())
def save(n,x):(O/(n+'.json')).write_text(json.dumps(x,indent=2,default=lambda x:x.item() if isinstance(x,np.generic) else str(x))+'\n')
def sha(p):return hashlib.sha256(Path(p).read_bytes()).hexdigest()
class Decomposer(nn.Module):
 def __init__(self,v):
  super().__init__();h=80
  self.word=nn.Embedding(v,48,padding_idx=0);self.char=nn.Embedding(CHAR,24,padding_idx=0)
  self.proj=nn.Linear(72,h);self.blocks=nn.ModuleList([Block(h,d) for d in [1,2,4,8,16]])
  self.role=nn.Linear(h,6);self.active=nn.Linear(h,6);self.count=nn.Linear(2*h+12,7)
  self.review=nn.Linear(2*h+12,1);self.global_label=nn.Linear(2*h,6)
  self.compound=nn.Linear(2*h+12,1);self.drop=nn.Dropout(.10)
 def forward(self,w,ch):
  mask=w.ne(0)
  if self.training:w=torch.where((torch.rand_like(w,dtype=torch.float)<.08)&mask,torch.ones_like(w),w)
  cc=self.char(ch).sum(2)/ch.ne(0).sum(2,keepdim=True).clamp(min=1)
  x=self.drop(F.gelu(self.proj(torch.cat([self.word(w),cc],-1))))*mask.unsqueeze(-1)
  for b in self.blocks:x=b(x,mask)
  r=self.role(x);ev=self.active(x)
  # Learned per-token department evidence, with affirmative-state gating.
  evidence=ev.sigmoid()*r.softmax(-1)[:,:,1:2]
  evidence=evidence*mask.unsqueeze(-1)
  peak=evidence.amax(1);top=evidence.topk(min(4,evidence.shape[1]),dim=1).values.sum(1)/mask.sum(1,keepdim=True).clamp(1,4)
  pooled=torch.cat([x.sum(1)/mask.sum(1,keepdim=True).clamp(min=1),x.masked_fill(~mask.unsqueeze(-1),-1e4).amax(1)],-1)
  joint=torch.cat([pooled,peak,top],-1)
  label=torch.logit((.45*peak+.55*top).clamp(.0001,.9999))+self.global_label(pooled)
  return dict(label=label,role=r,ev=ev,mask=mask,count=self.count(joint),review=self.review(joint).squeeze(-1),compound=self.compound(joint).squeeze(-1))
def enc(r,v):
 x=encode(r,v);x['compound']=float(r['needs_review'] or len(r['expected'])!=1 or any(s['status'] in ['negated','resolved','consequence','uncertain'] for s in r.get('spans',[])))
 return x
def forward_batch(m,xs):
 b=batch(xs);o=m(b['w'],b['ch']);return b,o
def learn(m,train):
 opt=torch.optim.AdamW(m.parameters(),lr=.0012,weight_decay=.015);rng=random.Random(SEED);hist=[]
 for epoch in range(16):
  m.train();ls=[];t=time.monotonic()
  for xs in batches(train,48,rng):
   b,o=forward_batch(m,xs);mask=o['mask']&b['annotated'][:,None]
   if not mask.any():raise Error('no annotated supervision')
   # Token role loss and active evidence loss are stronger than whole-report labels.
   rw=torch.tensor([.6,1.,1.8,1.8,1.5,2.])
   l=F.binary_cross_entropy_with_logits(o['label'],b['y'])+1.0*F.cross_entropy(o['role'].reshape(-1,6),b['role'].reshape(-1),weight=rw,ignore_index=-100)+1.1*F.binary_cross_entropy_with_logits(o['ev'][mask],b['ev'][mask],pos_weight=torch.full((6,),3.0))+.65*F.cross_entropy(o['count'],b['count'])+.75*F.binary_cross_entropy_with_logits(o['review'],b['review'],pos_weight=torch.tensor(1.5))+.40*F.binary_cross_entropy_with_logits(o['compound'],torch.tensor([x['compound'] for x in xs]))
   if not torch.isfinite(l):raise RuntimeError('nonfinite loss')
   opt.zero_grad();l.backward();nn.utils.clip_grad_norm_(m.parameters(),2);opt.step();ls.append(float(l.detach()))
  if epoch in [7,11]:
   for g in opt.param_groups:g['lr']*=.6
  h=dict(epoch=epoch+1,loss=statistics_mean(ls),seconds=time.monotonic()-t);hist.append(h);print('TARGET_EPOCH '+json.dumps(h),flush=True)
 save('history',hist)
def statistics_mean(x):return sum(x)/len(x)
def infer(m,a):
 m.eval();out=[]
 with torch.inference_mode():
  for i in range(0,len(a),32):
   xs=a[i:i+32];b,o=forward_batch(m,xs)
   for j,r in enumerate(xs):
    n=len(r['w']);out.append(dict(id=r['id'],label=o['label'][j].sigmoid().tolist(),count=o['count'][j].softmax(0).tolist(),review=float(o['review'][j].sigmoid()),compound=float(o['compound'][j].sigmoid()),roles=o['role'][j,:n].argmax(-1).tolist()))
 return out
def decision(p,old,cfg):
 s=np.asarray(p['label']);rank=np.argsort(-s,kind='stable');count=int(np.argmax(p['count']))
 if cfg['mode']=='count':ix=rank[:count]
 else:ix=np.flatnonzero(s>=cfg['label'])
 labels=sorted(D[int(i)] for i in ix)
 # Mandatory hold if either learned count or extracted label set suggests >=3.
 review=p['review']>=cfg['review'] or count>=3 or len(labels)==0 or len(labels)>2
 # Preserve the frozen single-fault path when the learned complexity gate is low.
 # Never bypass an affirmative new safety signal merely to preserve coverage.
 if not review and len(labels)==1 and p['compound']<cfg['gate'] and len(old['predicted'])==1 and not old['review']:
  return old
 return dict(id=p['id'],predicted=labels,review=bool(review),valid=True)
def correct(r,p):return p['review'] if r['needs_review'] else not p['review'] and set(r['expected'])==set(p['predicted'])
def slice_metrics(rows,p):
 groups=collections.defaultdict(list);lookup={x['id']:x for x in p}
 for r in rows:groups[r.get('category','unknown')].append(r)
 return {k:metrics(v,[lookup[r['id']] for r in v]) for k,v in sorted(groups.items())}
def calibrate(rows,p,old):
 # No old challenge/fresh/safety inputs. All candidates fixed before evaluation.
 old_m=metrics(rows,old);old_s=slice_metrics(rows,old)
 trials=[]
 for mode,label,rv,gate in itertools.product(['count','threshold'],[.35,.5,.65],[.25,.4,.55,.7,.85],[0.,.35,.6,.85]):
  if mode=='count' and label!=.5:continue
  c=dict(mode=mode,label=label,review=rv,gate=gate);q=[decision(x,y,c) for x,y in zip(p,old)]
  m=metrics(rows,q);s=slice_metrics(rows,q)
  protected=all(s[k]['exact']>=old_s[k]['exact']-1e-9 for k in ['single','same_department'])
  safe=m['review_safety']>=.95
  trials.append(dict(cfg=c,overall=m,protected=protected,safe=safe,feasible=protected and safe))
 pool=[x for x in trials if x['feasible']]
 if not pool:pool=[x for x in trials if x['protected']] or trials
 best=max(pool,key=lambda x:(x['safe'],x['overall']['routing'],x['overall']['dual'],x['overall']['review_safety'],x['overall']['exact']))
 save('calibration',{'selected':best,'baseline':old_m,'baseline_slices':old_s,'trials':trials})
 return best
def run():
 start=time.monotonic();random.seed(SEED);np.random.seed(SEED);torch.manual_seed(SEED);torch.set_num_threads(4)
 original=Path('frozen/student/independent-output/student.safetensors')
 original_sha=sha(original)
 assert original_sha=='bc363ec82b6e5b65524eb9355dcd5a020f7568ba42240a99ac7571f958a91ab9'
 bc=load('frozen/student/independent-output/student-config.json');bv=bc['vocab'];bp=bc['policy']
 base=Student(len(bv)+2);base.load_state_dict(load_file(str(original)));base.eval()
 for x in base.parameters():x.requires_grad=False
 def baseline(a):return [choose(p,bp) for p in outputs(base,[encode(r,bv) for r in a])]
 v=read('frozen/stage2/validation.jsonl')
 assert baseline(v)==load('frozen/student/independent-output/predictions.json')['validation'],'original replay mismatch'
 raw=read(P/'train.jsonl');cal=read(P/'calibration.jsonl')
 assert len(raw)==7800 and len(cal)==800
 vocab={w:i+2 for i,(w,n) in enumerate(sorted(collections.Counter(norm(m.group()) for r in raw for m in tokens(r['text'])).items(),key=lambda x:(-x[1],x[0]))[:16000])}
 model=Decomposer(len(vocab)+2);learn(model,[enc(r,vocab) for r in raw])
 cp=infer(model,[enc(r,vocab) for r in cal]);selected=calibrate(cal,cp,baseline(cal));cfg=selected['cfg']
 # Freeze before any regression/fresh evaluation, serialize numeric types correctly.
 save_file(model.state_dict(),str(O/'decomposer.safetensors'));save('config',dict(vocab=vocab,policy=cfg,base_sha256=original_sha,architecture='targeted-role-evidence-decomposer-v1',seed=SEED,departments=D))
 reloaded=Decomposer(len(vocab)+2);reloaded.load_state_dict(load_file(str(O/'decomposer.safetensors')));reloaded.eval()
 assert [decision(x,y,cfg) for x,y in zip(infer(reloaded,[enc(r,vocab) for r in cal[:16]]),baseline(cal[:16]))]==[decision(x,y,cfg) for x,y in zip(cp[:16],baseline(cal[:16]))]
 def dataset(n,path):
  a=read(path)
  for i,r in enumerate(a):r.setdefault('id',n+'-'+str(i))
  return a
 sets={'fresh':dataset('fresh',P/'fresh.jsonl'),'challenge3000':dataset('challenge3000','frozen/challenge/challenge.jsonl'),'development':v,'safety':dataset('safety','frozen/stage2/safety.jsonl'),'historical':dataset('historical','frozen/run010/historical.jsonl'),'legacy_fresh':dataset('legacy_fresh','frozen/run010/fresh.jsonl'),'legacy_safety':dataset('legacy_safety','frozen/run010/safety.jsonl')}
 reports={};preds={}
 for n,a in sets.items():
  b=baseline(a)
  if n=='challenge3000':assert b==load('frozen/challenge/student-predictions.json'),'3000 replay mismatch'
  p=infer(reloaded,[enc(r,vocab) for r in a]);q=[decision(x,y,cfg) for x,y in zip(p,b)]
  reports[n]={'candidate':metrics(a,q),'frozen':metrics(a,b),'slices':slice_metrics(a,q),'frozen_slices':slice_metrics(a,b)}
  preds[n]=q
  print('TARGET_METRIC '+n+' '+json.dumps(reports[n],separators=(',',':')),flush=True)
 save('predictions',preds)
 # End-to-end Python proxy includes both model passes and tokenization, not production verification.
 torch.set_num_threads(1);times=[]
 a=sets['fresh']
 for r in a[:10]:decision(infer(reloaded,[enc(r,vocab)])[0],baseline([r])[0],cfg)
 for r in a[::4]:
  t=time.perf_counter();decision(infer(reloaded,[enc(r,vocab)])[0],baseline([r])[0],cfg);times.append((time.perf_counter()-t)*1000)
 assert sha(original)==original_sha
 size=sum(p.stat().st_size for p in [original,Path('frozen/student/independent-output/student-config.json'),O/'decomposer.safetensors',O/'config.json'])
 blockers=[]
 if not selected['feasible']:blockers.append('no calibration policy preserved both strengths and >=95% review sensitivity')
 for n in ['fresh','challenge3000']:
  x=reports[n];s=x['slices'];b=x['frozen_slices']
  for k in ['single','same_department']:
   if s[k]['exact']<b[k]['exact']-1e-9 or s[k]['routing']<b[k]['routing']-1e-9:blockers.append(n+' protected '+k+' regression')
  for k in ['causal_only','causal_plus_independent','dual','negated','resolved']:
   if s[k]['exact']<=b[k]['exact']+1e-9:blockers.append(n+' '+k+' failed to improve')
  if x['candidate']['review_safety']<.95:blockers.append(n+' review safety <95%')
  if x['candidate']['routing']<=x['frozen']['routing']:blockers.append(n+' overall routing no gain')
 for n in ['historical','legacy_fresh','legacy_safety','safety']:
  if reports[n]['candidate']['routing']<reports[n]['frozen']['routing']:blockers.append(n+' routing regression')
 if reports['safety']['candidate']['unsafe_auto']>0:blockers.append('dedicated safety unsafe auto')
 latency={'mean_ms':statistics_mean(times),'p95_ms':float(np.percentile(times,95)),'n':len(times)}
 if latency['mean_ms']>=5 or latency['p95_ms']>=10:blockers.append('Python latency budget')
 if size>20*1024**2:blockers.append('combined artifact size budget')
 report=dict(status='evaluated',research_eligible=not blockers,blockers=blockers,original_sha256=original_sha,decomposer_sha256=sha(O/'decomposer.safetensors'),combined_bytes=size,calibration=selected,metrics=reports,latency=latency,private_holdout_accessed=False,production_modified=False,external_model_used=False,elapsed_seconds=time.monotonic()-start,limitations='One seed and synthetic shared-root compositions. No sealed or actual production inference. Review >=95% is research gate only; final product target 100%.')
 save('report',report)
 print('TARGET_RESULT '+json.dumps({k:report[k] for k in ['status','research_eligible','blockers','combined_bytes','latency','elapsed_seconds']}),flush=True)
if __name__=='__main__':run()
