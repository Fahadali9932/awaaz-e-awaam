import sys,json,time,hashlib,os,shutil,statistics
from pathlib import Path
from teacher import read,metric,qualify,save,OUT,D
# CPU-only bounded matched adaptation. No sealed or calibration input.
def main():
 report={'status':'blocked','teacher_qualified':False,'production_modified':False,'holdout_accessed':False}
 start=time.monotonic()
 try:
  import numpy as np
  import torch
  from transformers import AutoTokenizer,AutoModel
  from sklearn.feature_extraction.text import TfidfVectorizer
  from sklearn.pipeline import FeatureUnion
  from sklearn.linear_model import LogisticRegression
  from sklearn.multiclass import OneVsRestClassifier
  torch.set_num_threads(4);torch.manual_seed(17026);np.random.seed(17026)
  train=read('train');val=read('validation');base=json.loads(Path('stage3-input/baseline.json').read_text())
  def y(rows):return np.array([[d in r['expected'] for d in D]+[r['needs_review']] for r in rows],dtype=np.float32)
  Y=y(train)
  def pred(a,p):
   out=[]
   for r,v in zip(a,p):
    labels=[d for d,x in zip(D,v[:6]) if x>=.5]
    out.append(dict(id=r['id'],predicted=labels,review=bool(v[6]>=.5 or not labels or len(labels)>2),valid=True))
   return out
  # Identical labels, fixed threshold and no calibration or selection sweep.
  text=[r['text'] for r in train];vt=[r['text'] for r in val]
  vector=FeatureUnion([('w',TfidfVectorizer(ngram_range=(1,2),max_features=22000,sublinear_tf=True)),('c',TfidfVectorizer(analyzer='char',ngram_range=(3,5),max_features=30000,sublinear_tf=True))])
  X=vector.fit_transform(text);Z=vector.transform(vt)
  clf=OneVsRestClassifier(LogisticRegression(C=2,solver='liblinear',max_iter=500,random_state=17026)).fit(X,Y)
  report['tfidf']=metric(val,pred(val,clf.predict_proba(Z)));report['baseline']=metric(val,base)
  print('ENCODER_CONTROL '+json.dumps(report),flush=True);save('encoder-report',report)
  rev='e73636d4f797dec63c3081bb6ed5c7b0bb3f2089'
  if shutil.disk_usage('.').free<4*1024**3:raise RuntimeError('insufficient disk')
  name='FacebookAI/xlm-roberta-base'
  tok=AutoTokenizer.from_pretrained(name,revision=rev,trust_remote_code=False)
  model=AutoModel.from_pretrained(name,revision=rev,use_safetensors=True,trust_remote_code=False)
  report['revision']=rev
  def batches(a,bs=8):
   for i in range(0,len(a),bs):
    rs=a[i:i+bs];x=tok([r['text'] for r in rs],padding=True,truncation=False,return_tensors='pt')
    if x['input_ids'].shape[1]>512:raise ValueError('encoder length limit, no silent truncation')
    yield rs,x
  def pool(o,x):
   mask=x['attention_mask'].unsqueeze(-1);return (o.last_hidden_state*mask).sum(1)/mask.sum(1).clamp(min=1)
  model.eval()
  def embed(a):
   z=[]
   with torch.no_grad():
    for _,x in batches(a):z.append(pool(model(**x),x).numpy())
   return np.vstack(z)
  t=time.monotonic();F=embed(train[:16]);secs=time.monotonic()-t
  report['frozen_preflight_seconds_16']=secs
  if secs*800/16>900:raise RuntimeError('frozen encoder projected budget >15min')
  X=embed(train);Z=embed(val)
  cl=OneVsRestClassifier(LogisticRegression(C=2,max_iter=500,random_state=17026)).fit(X,Y)
  report['frozen']=metric(val,pred(val,cl.predict_proba(Z)));save('encoder-report',report)
  print('ENCODER_FROZEN '+json.dumps(report),flush=True)
  # Only last two transformer layers plus head trainable. No full fine-tuning claim.
  for p in model.parameters():p.requires_grad=False
  for layer in model.encoder.layer[-2:]:
   for p in layer.parameters():p.requires_grad=True
  head=torch.nn.Linear(model.config.hidden_size,7)
  opt=torch.optim.AdamW([p for p in model.parameters() if p.requires_grad]+list(head.parameters()),lr=2e-5)
  rng=np.random.default_rng(17026);ordered=[train[i] for i in rng.permutation(len(train))]
  def step(rs,x):
   opt.zero_grad();logits=head(pool(model(**x),x));loss=torch.nn.functional.binary_cross_entropy_with_logits(logits,torch.tensor(y(rs)));loss.backward();opt.step();return float(loss.detach())
  model.train();head.train();t=time.monotonic()
  iterator=iter(batches(ordered));loss=[]
  for _ in range(2):rs,x=next(iterator);loss.append(step(rs,x))
  secs=time.monotonic()-t;report['adaptation_preflight_seconds_16']=secs
  remaining=1800-(time.monotonic()-start)
  if secs*600/16+report['frozen_preflight_seconds_16']*200/16>remaining:raise RuntimeError('adaptation exceeds bounded CPU budget')
  for rs,x in iterator:loss.append(step(rs,x))
  model.eval();head.eval();probs=[]
  with torch.no_grad():
   for _,x in batches(val):probs.append(torch.sigmoid(head(pool(model(**x),x))).numpy())
  p=pred(val,np.vstack(probs));report['adapted']=metric(val,p);report['epoch_loss']=float(np.mean(loss));report['epochs']=1
  report['adaptation_blockers']=qualify(report['adapted'],report['baseline'])
  report['status']='evaluated'
  save('adapted-predictions',p)
 except Exception as e:report['blocker']=type(e).__name__+': '+str(e)[:300]
 finally:report['seconds']=time.monotonic()-start;save('encoder-report',report);print('ENCODER_RESULT '+json.dumps(report),flush=True)
if __name__=='__main__':main()
