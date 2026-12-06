"""Independent small student, no pretrained network or teacher predictions.
Fixed seed/epochs, calibration-only policy selection, one development/regression pass."""
import collections,hashlib,json,math,random,re,time,unicodedata,os,itertools
from pathlib import Path
import numpy as np
import torch
from torch import nn
from torch.nn import functional as F
from safetensors.torch import save_file,load_file
D=['kelectric','kmc','kwsc','sbca','ssgc','sswmb']
ROLES=['context','affirmed','negated','resolved','consequence','uncertain']
SEED=17026; CHAR=8192; NG=12; MAX_TOKENS=512
ROOT=Path('independent-input');OUT=Path('independent-output');OUT.mkdir(exist_ok=True)
def read(n):return [json.loads(s) for s in (ROOT/(n+'.jsonl')).read_text().splitlines() if s.strip()]
def save(n,x):(OUT/(n+'.json')).write_text(json.dumps(x,indent=2,ensure_ascii=False)+'\n')
def norm(t):return unicodedata.normalize('NFKC',t).casefold()
def tokens(t):return list(re.finditer(r"\w+|[^\w\s]",t,re.UNICODE))
def char_ids(s):
 s='^'+norm(s)+'$'; grams=list(dict.fromkeys(s[i:i+n] for n in (2,3,4) for i in range(max(0,len(s)-n+1))))
 # Spread across the full word rather than keeping only the prefix.
 h=sorted({int.from_bytes(hashlib.blake2s(g.encode(),digest_size=4).digest(),'little')%(CHAR-1)+1 for g in grams})[:NG]
 return h+[0]*(NG-len(h))
def utf16(t):return len(t.encode('utf-16-le'))//2
def encode(r,vocab):
 text=r['text']; ts=tokens(text)
 if not ts or len(ts)>MAX_TOKENS:raise ValueError('empty or over token budget: '+r['id'])
 ids=[]; chars=[]; role=[]; ev=[]; offsets=[]
 spans=r.get('spans',[]); causal=any(e['type']=='causes_consequence' for e in r.get('relations',[]))
 roots={e['from'] for e in r.get('relations',[]) if e['type']=='causes_consequence'}
 root_labels=[any(s['id'] in roots and s['department']==d for s in spans) for d in D]
 for m in ts:
  w=norm(m.group()); ids.append(vocab.get(w,1));chars.append(char_ids(w))
  a,b=utf16(text[:m.start()]),utf16(text[:m.end()]);offsets.append([a,b])
  hit=[s for s in spans if min(b,s['end'])>max(a,s['start'])]
  s=max(hit,key=lambda x:min(b,x['end'])-max(a,x['start'])) if hit else None
  role.append(ROLES.index(s['status']) if s else 0 if spans else -100)
  ev.append([float(bool(s and s['status']=='affirmed' and s['department']==d)) for d in D])
 return {'id':r['id'],'w':np.asarray(ids,dtype=np.int64),'ch':np.asarray(chars,dtype=np.int64),'role':np.asarray(role,dtype=np.int64),'ev':np.asarray(ev,dtype=np.float32),'y':np.array([d in r['expected'] for d in D],dtype=np.float32),'count':len(r['expected']),'review':float(r['needs_review']),'annotated':bool(spans),'causal':causal,'root':np.asarray(root_labels,dtype=np.float32),'offsets':offsets}
def batch(xs):
 b=len(xs);n=max(len(r['w']) for r in xs)
 w=np.zeros((b,n),np.int64);ch=np.zeros((b,n,NG),np.int64);role=np.full((b,n),-100,np.int64);ev=np.zeros((b,n,6),np.float32)
 for i,r in enumerate(xs):
  k=len(r['w']);w[i,:k]=r['w'];ch[i,:k]=r['ch'];role[i,:k]=r['role'];ev[i,:k]=r['ev']
 return dict(w=torch.from_numpy(w),ch=torch.from_numpy(ch),role=torch.from_numpy(role),ev=torch.from_numpy(ev),y=torch.tensor(np.stack([r['y'] for r in xs])),count=torch.tensor([r['count'] for r in xs]),review=torch.tensor([r['review'] for r in xs]),annotated=torch.tensor([r['annotated'] for r in xs]),causal=torch.tensor([r['causal'] for r in xs]),root=torch.tensor(np.stack([r['root'] for r in xs])))
class Block(nn.Module):
 def __init__(self,h,d):
  super().__init__();self.conv=nn.Conv1d(h,h,3,padding=d,dilation=d);self.norm=nn.LayerNorm(h);self.drop=nn.Dropout(.12)
 def forward(self,x,mask):return self.norm(x+self.drop(F.gelu(self.conv(x.transpose(1,2)).transpose(1,2))))*mask.unsqueeze(-1)
class Student(nn.Module):
 def __init__(self,v):
  super().__init__();h=96
  self.word=nn.Embedding(v,48,padding_idx=0);self.char=nn.Embedding(CHAR,24,padding_idx=0);self.proj=nn.Linear(72,h)
  self.blocks=nn.ModuleList([Block(h,d) for d in (1,2,4)])
  self.queries=nn.Parameter(torch.randn(6,h)*.10)
  self.label_value=nn.Parameter(torch.randn(6,h)*.10);self.label_bias=nn.Parameter(torch.zeros(6))
  self.global_label=nn.Linear(h*2,6)
  self.role=nn.Linear(h,6);self.count=nn.Linear(h*2+6,7);self.review=nn.Linear(h*2+6,1);self.root=nn.Linear(h*2,6)
  self.drop=nn.Dropout(.15)
 def forward(self,w,ch):
  mask=w.ne(0)
  if self.training:w=torch.where((torch.rand_like(w,dtype=torch.float)<.08)&mask,torch.ones_like(w),w)
  char=self.char(ch).sum(2)/ch.ne(0).sum(2,keepdim=True).clamp(min=1)
  x=self.drop(F.gelu(self.proj(torch.cat([self.word(w),char],-1))))*mask.unsqueeze(-1)
  for block in self.blocks:x=block(x,mask)
  e=torch.einsum('blh,dh->bld',x,self.queries)
  att=e.masked_fill(~mask.unsqueeze(-1),-1e4).softmax(1)
  v=torch.einsum('bld,blh->bdh',att,x)
  pooled=torch.cat([x.sum(1)/mask.sum(1,keepdim=True).clamp(min=1),x.masked_fill(~mask.unsqueeze(-1),-1e4).amax(1)],-1)
  # Per-label evidence and global contextual classifier cooperate.
  label=(v*self.label_value.unsqueeze(0)).sum(-1)+self.label_bias+self.global_label(pooled)
  joint=torch.cat([pooled,label],-1)
  return {'label':label,'role':self.role(x),'ev':e,'count':self.count(joint),'review':self.review(joint).squeeze(-1),'root':self.root(pooled),'mask':mask}
def weights(a):
 y=np.stack([r['y'] for r in a]);n=len(a);p=y.sum(0);lab=torch.tensor(np.sqrt((n-p)/np.maximum(p,1)).clip(1,4),dtype=torch.float32)
 co=np.bincount([r['count'] for r in a],minlength=7);cw=torch.tensor(np.sqrt(n/np.maximum(co,1)).clip(1,5),dtype=torch.float32);cw[torch.tensor(co==0)]=0
 rc=np.bincount(np.concatenate([r['role'][r['role']>=0] for r in a]),minlength=6);rw=torch.tensor(np.sqrt(max(1,rc.max())/np.maximum(rc,1)).clip(1,5),dtype=torch.float32)
 nr=sum(r['review'] for r in a);review=torch.tensor(min(5,math.sqrt((n-nr)/max(nr,1))),dtype=torch.float32)
 return lab,cw,rw,review
def loss(o,b,ws,strong):
 lab,cw,rw,rv=ws
 l=F.binary_cross_entropy_with_logits(o['label'],b['y'],pos_weight=lab)+.30*F.cross_entropy(o['count'],b['count'],weight=cw)+.55*F.binary_cross_entropy_with_logits(o['review'],b['review'],pos_weight=rv)
 if strong:
  annotated=b['annotated'][:,None]&o['mask']
  if annotated.any():
   l+=.45*F.cross_entropy(o['role'].reshape(-1,6),b['role'].reshape(-1),weight=rw,ignore_index=-100)
   l+=.55*F.binary_cross_entropy_with_logits(o['ev'][annotated],b['ev'][annotated],pos_weight=torch.full((6,),3.0))
  if b['causal'].any():l+=.25*F.binary_cross_entropy_with_logits(o['root'][b['causal']],b['root'][b['causal']])
 return l
def batches(a,bs,rng):
 # Length buckets reduce padding, randomize within buckets and batch order.
 order=list(range(len(a)));rng.shuffle(order);chunks=[]
 for i in range(0,len(order),bs*16):
  q=sorted(order[i:i+bs*16],key=lambda j:len(a[j]['w']))
  chunks.extend([q[j:j+bs] for j in range(0,len(q),bs)])
 rng.shuffle(chunks)
 for q in chunks:yield [a[i] for i in q]
def run_epoch(model,a,opt,ws,rng,strong,bs):
 model.train();ls=[]
 for xs in batches(a,bs,rng):
  b=batch(xs);opt.zero_grad();o=model(b['w'],b['ch']);l=loss(o,b,ws,strong)
  if not torch.isfinite(l):raise RuntimeError('nonfinite loss')
  l.backward();nn.utils.clip_grad_norm_(model.parameters(),2);opt.step();ls.append(float(l.detach()))
 return float(np.mean(ls))
def outputs(model,a):
 model.eval();pred=[]
 with torch.inference_mode():
  for i in range(0,len(a),32):
   xs=a[i:i+32];b=batch(xs);o=model(b['w'],b['ch'])
   for j,r in enumerate(xs):
    n=len(r['w']);pred.append(dict(id=r['id'],label=o['label'][j].sigmoid().tolist(),count=o['count'][j].softmax(0).tolist(),review=float(o['review'][j].sigmoid()),roles=o['role'][j,:n].argmax(-1).tolist(),evidence=o['ev'][j,:n].sigmoid().tolist(),root=o['root'][j].sigmoid().tolist()))
 return pred
def choose(p,policy):
 scores=np.asarray(p['label']);rank=np.argsort(-scores,kind='stable')
 if policy['mode']=='count':
  k=int(np.argmax(p['count']));ix=rank[:k]
 else:ix=np.flatnonzero(scores>=policy['label_threshold'])
 ds=sorted(D[int(i)] for i in ix)
 review=p['review']>=policy['review_threshold'] or len(ds)==0 or len(ds)>2
 return {'id':p['id'],'predicted':ds,'review':bool(review),'valid':True}
def metrics(a,p):
 m={x['id']:x for x in p};z=[(r,m[r['id']]) for r in a]
 def exact(r,x):return set(r['expected'])==set(x['predicted'])
 def rate(q,fn):return sum(fn(r,x) for r,x in q)/len(q) if q else None
 v=[(r,x) for r,x in z if not r['needs_review']];h=[(r,x) for r,x in z if r['needs_review']]
 s=[(r,x) for r,x in v if len(r['expected'])==1];d=[(r,x) for r,x in v if len(r['expected'])==2]
 c=[(r,x) for r,x in z if 'causal' in r.get('category','') or r.get('category')=='validation_L3']
 f1=[]
 for k in D:
  tp=sum(k in r['expected'] and k in x['predicted'] for r,x in z);fp=sum(k not in r['expected'] and k in x['predicted'] for r,x in z);fn=sum(k in r['expected'] and k not in x['predicted'] for r,x in z);f1.append(2*tp/max(1,2*tp+fp+fn))
 return dict(n=len(z),single_n=len(s),dual_n=len(d),causal_n=len(c),review_n=len(h),exact=rate(z,exact),single=rate(s,exact),dual=rate(d,exact),causal=rate(c,exact),macro_f1=float(np.mean(f1)),routing=rate(z,lambda r,x:x['review'] if r['needs_review'] else not x['review'] and exact(r,x)),coverage=rate(v,lambda r,x:not x['review']),review_safety=rate(h,lambda r,x:x['review']),unsafe_auto=sum(not x['review'] for r,x in h),missed=rate(z,lambda r,x:bool(set(r['expected'])-set(x['predicted']))),extra=rate(z,lambda r,x:bool(set(x['predicted'])-set(r['expected']))))
def calibrate(a,p,base):
 bm=metrics(a,base);trials=[]
 for mode in ['count','threshold']:
  for lt in ([.5] if mode=='count' else [.25,.35,.45,.55,.65]):
   for rt in [.25,.35,.45,.55,.65,.75,.85]:
    cfg=dict(mode=mode,label_threshold=lt,review_threshold=rt);m=metrics(a,[choose(x,cfg) for x in p])
    eligible=m['review_safety']>=bm['review_safety'] and m['coverage']>=bm['coverage']
    trials.append({'policy':cfg,'metric':m,'calibration_feasible':eligible})
 # Selection is on calibration only; no development or safety adjustment.
 pool=[x for x in trials if x['calibration_feasible']] or trials
 best=max(pool,key=lambda x:(x['metric']['routing'],x['metric']['dual'],x['metric']['review_safety'],x['metric']['exact'],x['metric']['coverage']))
 save('calibration',{'baseline':bm,'selected':best,'trials':trials,'feasible_count':sum(x['calibration_feasible'] for x in trials)})
 return best
def span_metrics(a,p):
 # Metrics against gold semantic roles/evidence, not generated rationales.
 gold=[];pred=[];tp=fp=fn=0;root_total=root_exact=0
 for r,q in zip(a,p):
  if not r['annotated']:continue
  gold.extend(r['role'].tolist());pred.extend(q['roles'])
  g=r['ev']>0;v=np.asarray(q['evidence'])>=.5
  tp+=int((g&v).sum());fp+=int((~g&v).sum());fn+=int((g&~v).sum())
  if r['causal']:
   root_total+=1;root_exact+=int(np.array_equal(r['root']>0,np.asarray(q['root'])>=.5))
 roles={}
 for i,k in enumerate(ROLES):
  t=sum(g==i and p==i for g,p in zip(gold,pred));f=sum(g!=i and p==i for g,p in zip(gold,pred));n=sum(g==i and p!=i for g,p in zip(gold,pred));roles[k]=dict(n=t+n,f1=2*t/max(1,2*t+f+n))
 return dict(role_f1=roles,active_token_f1=2*tp/max(1,2*tp+fp+fn),causal_root_n=root_total,causal_root_exact=root_exact/max(1,root_total))
def main():
 start=time.monotonic();random.seed(SEED);np.random.seed(SEED);torch.manual_seed(SEED);torch.set_num_threads(4)
 rng=random.Random(SEED)
 raw=read('train');weak=read('weak_train')
 assert len(raw)==600 and len(weak)>=600 and all(r['split']=='train' for r in raw+weak)
 freq=collections.Counter(norm(m.group()) for r in raw+weak for m in tokens(r['text']))
 vocab={w:i+2 for i,(w,n) in enumerate(sorted(freq.items(),key=lambda x:(-x[1],x[0]))[:16000])}
 g=[encode(r,vocab) for r in raw];w=[encode(r,vocab) for r in weak]
 model=Student(len(vocab)+2);wsw=weights(w);wsg=weights(g)
 opt=torch.optim.AdamW(model.parameters(),lr=.0015,weight_decay=.01)
 history=[]
 # Weak warm-up followed by strong role-aware learning. Weak labels are not gold.
 for epoch in range(2):
  t=time.monotonic();v=run_epoch(model,w,opt,wsw,rng,False,64);history.append({'phase':'weak','epoch':epoch+1,'loss':v,'seconds':time.monotonic()-t});print('STUDENT_EPOCH '+json.dumps(history[-1]),flush=True)
 opt=torch.optim.AdamW(model.parameters(),lr=.0008,weight_decay=.015)
 for epoch in range(18):
  t=time.monotonic();v=run_epoch(model,g,opt,wsg,rng,True,32)
  history.append({'phase':'strong','epoch':epoch+1,'loss':v,'seconds':time.monotonic()-t});print('STUDENT_EPOCH '+json.dumps(history[-1]),flush=True)
  if epoch in [7,12]:
   for pg in opt.param_groups:pg['lr']*=.65
 save('training-history',history)
 cal=read('calibration');ce=[encode(r,vocab) for r in cal];sel=calibrate(cal,outputs(model,ce),read('baseline_calibration'));policy=sel['policy']
 # Freeze weights and policy before touching other evaluation metrics.
 save_file(model.state_dict(),str(OUT/'student.safetensors'));save('student-config',{'architecture':'scratch-char-word-label-attention-v1','vocab':vocab,'char_buckets':CHAR,'char_features':NG,'max_tokens':MAX_TOKENS,'departments':D,'roles':ROLES,'policy':policy,'seed':SEED})
 model2=Student(len(vocab)+2);model2.load_state_dict(load_file(str(OUT/'student.safetensors')));model2.eval()
 a=outputs(model,ce[:4]);b=outputs(model2,ce[:4])
 if any(not np.allclose(x['label'],y['label'],atol=1e-6) for x,y in zip(a,b)):raise RuntimeError('export round-trip mismatch')
 summary={};all_predictions={}
 for name in ['validation','safety','legacy_historical','legacy_fresh','legacy_safety']:
  r=read(name);e=[encode(x,vocab) for x in r];p=outputs(model2,e);q=[choose(x,policy) for x in p]
  summary[name]={'candidate':metrics(r,q),'baseline':metrics(r,read('baseline_'+name))}
  if name=='validation':summary[name]['evidence']=span_metrics(e,p)
  all_predictions[name]=q
  print('STUDENT_METRIC '+name+' '+json.dumps(summary[name]),flush=True)
 save('predictions',all_predictions)
 torch.set_num_threads(1);val=read('validation');times=[]
 with torch.inference_mode():
  for r in val[:10]:outputs(model2,[encode(r,vocab)])
  for r in val:
   t=time.perf_counter();p=outputs(model2,[encode(r,vocab)])[0];choose(p,policy);times.append((time.perf_counter()-t)*1000)
 artifact_bytes=sum((OUT/n).stat().st_size for n in ['student.safetensors','student-config.json'])
 blockers=[];v=summary['validation']['candidate'];base=summary['validation']['baseline']
 if not sel['calibration_feasible']:blockers.append('calibration constraints not met')
 if v['routing']<base['routing']+.05-1e-9:blockers.append('development routing gain <5pp')
 for k in ['single','dual','coverage','review_safety']:
  if v[k]<base[k]-1e-9:blockers.append('development '+k+' regression')
 for name in ['legacy_historical','legacy_fresh','legacy_safety']:
  c=summary[name]['candidate'];b=summary[name]['baseline']
  if c['routing']<b['routing']-1e-9:blockers.append(name+' routing regression')
  if c['review_safety'] is not None and b['review_safety'] is not None and c['review_safety']<b['review_safety']-1e-9:blockers.append(name+' review safety regression')
 if summary['safety']['candidate']['unsafe_auto']>0:blockers.append('dedicated safety unsafe auto-routing')
 # Research admission and product targets separate; no production latency assertion.
 targets={'single':v['single']>=.95,'dual':v['dual']>=.90,'causal':v['causal']>=.95,'routing':v['routing']>=.90,'coverage':v['coverage']>=.95,'safety':summary['safety']['candidate']['unsafe_auto']==0,'artifact_size':artifact_bytes<=20*1024*1024,'python_proxy_latency':np.mean(times)<5 and np.percentile(times,95)<10}
 report={'status':'evaluated','architecture':'scratch-char-word-label-attention-v1','seed':SEED,'gold':len(g),'weak':len(w),'parameter_count':sum(x.numel() for x in model.parameters()),'artifact_bytes':artifact_bytes,'model_sha256':hashlib.sha256((OUT/'student.safetensors').read_bytes()).hexdigest(),'policy':policy,'metrics':summary,'research_eligible':not blockers,'blockers':blockers,'targets_on_public_development':targets,'latency_python_cpu_proxy':{'n':len(times),'mean_ms':float(np.mean(times)),'p95_ms':float(np.percentile(times,95))},'production_ready':False,'private_holdout_accessed':False,'teacher_predictions_used':False,'pretrained_weights_used':False,'production_modified':False,'elapsed_seconds':time.monotonic()-start,'limitations':['Single seed; synthetic and controlled-composition data, weak source labels imperfect.','Stage 3 generative teacher gate not passed: supervised-only alternative.','Python proxy latency is not Supabase Edge/Deno runtime verification.','No private final evaluation or deployment.']}
 save('report',report);print('STUDENT_RESULT '+json.dumps(report),flush=True)
if __name__=='__main__':main()
