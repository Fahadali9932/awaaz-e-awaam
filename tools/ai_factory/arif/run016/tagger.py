"""Research-only word-level semantic tagger and independent full-text heads."""
import re,unicodedata,hashlib,random
import numpy as np
import torch
from torch import nn
from sklearn.feature_extraction import DictVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.pipeline import FeatureUnion
from sklearn.multiclass import OneVsRestClassifier
D=["kelectric","kmc","kwsc","sbca","ssgc","sswmb"]
R=["context","affirmed","negated","resolved","consequence","uncertain"]
SEED=16026
torch.set_num_threads(2)
def words(text):return list(re.finditer(r"\w+|[^\w\s]",text,re.UNICODE))
def norm(s):return unicodedata.normalize("NFKC",s).lower()
def tokens(r):return [norm(m.group()) for m in words(r["text"])]
def gold(r):
 roles=[];deps=[]
 for w in words(r["text"]):
  spans=[s for s in r.get("spans",[]) if s["start"]<=w.start() and w.end()<=s["end"]]
  s=spans[0] if spans else {"status":"context","department":None}
  roles.append(R.index(s["status"]));deps.append(D.index(s["department"])+1 if s["department"] in D else 0)
 return np.array(roles),np.array(deps)
def features(t,i):
 x=t[i];f={"w="+x:1,"bias":1,"position":i/max(1,len(t)-1)}
 for k in range(-3,4):
  v=t[i+k] if 0<=i+k<len(t) else "<edge>"
  f[str(k)+":"+v]=1
 for k in range(2,5):
  for j in range(len(x)-k+1):f["c="+x[j:j+k]]=1
 return f
def fit_linear(rows):
 v=DictVectorizer();allf=[];roles=[];deps=[]
 for r in rows:
  t=tokens(r);a,b=gold(r);allf.extend(features(t,i) for i in range(len(t)));roles.extend(a);deps.extend(b)
 x=v.fit_transform(allf)
 role=LogisticRegression(C=2,max_iter=180,solver="lbfgs",random_state=SEED).fit(x,roles)
 dept=LogisticRegression(C=2,max_iter=180,solver="lbfgs",random_state=SEED).fit(x,deps)
 return v,role,dept
def align(m,x,n):
 a=np.zeros((x.shape[0],n));a[:,m.classes_.astype(int)]=m.predict_proba(x);return a
def predict_linear(m,r):
 v,role,dept=m;t=tokens(r);x=v.transform([features(t,i) for i in range(len(t))])
 return align(role,x,len(R)),align(dept,x,7)
BUCKET=8192;SLOTS=7;MAX=480
def hid(s):return 1+int.from_bytes(hashlib.blake2b(s.encode(),digest_size=4).digest(),"little")%(BUCKET-1)
def encode(t):
 a=np.zeros((len(t),SLOTS),dtype=np.int64)
 for i,w in enumerate(t):
  s="<"+w+">";p=["w:"+w]+["c:"+s[j:j+3] for j in range(len(s)-2)]
  if len(p)>SLOTS:p=p[:4]+p[-3:]
  a[i,:len(p)]=[hid(z) for z in p]
 return a
class Tagger(nn.Module):
 def __init__(self):
  super().__init__();self.emb=nn.Embedding(BUCKET,32,padding_idx=0);self.gru=nn.GRU(32,48,batch_first=True,bidirectional=True);self.role=nn.Linear(96,len(R));self.dept=nn.Linear(96,7)
 def forward(self,x,lengths):
  z=self.emb(x).sum(2)/x.ne(0).sum(2,keepdim=True).clamp(min=1)
  z=nn.utils.rnn.pack_padded_sequence(z,lengths.cpu(),batch_first=True,enforce_sorted=False)
  z,_=self.gru(z);z,_=nn.utils.rnn.pad_packed_sequence(z,batch_first=True,total_length=x.shape[1]);return self.role(z),self.dept(z)
def fit_neural(rows):
 torch.manual_seed(SEED);m=Tagger();opt=torch.optim.AdamW(m.parameters(),lr=.004)
 seq=[]
 for r in rows:
  t=tokens(r);a,b=gold(r);seq.append((encode(t[:MAX]),a[:MAX],b[:MAX]))
 for ep in range(8):
  total=0
  for idx in torch.randperm(len(seq)).split(32):
   batch=[seq[int(i)] for i in idx];l=torch.tensor([len(x[0]) for x in batch]);w=int(l.max())
   x=np.zeros((len(batch),w,SLOTS),dtype=np.int64);a=np.full((len(batch),w),-100,dtype=np.int64);b=a.copy()
   for j,(t,r,d) in enumerate(batch):x[j,:len(t)]=t;a[j,:len(t)]=r;b[j,:len(t)]=d
   p,q=m(torch.from_numpy(x),l);loss=nn.functional.cross_entropy(p.transpose(1,2),torch.from_numpy(a))+nn.functional.cross_entropy(q.transpose(1,2),torch.from_numpy(b))
   opt.zero_grad();loss.backward();nn.utils.clip_grad_norm_(m.parameters(),2);opt.step();total+=float(loss.detach())*len(batch)
  print("TAGGER_EPOCH",ep+1,round(total/len(seq),4),flush=True)
 return m.eval()
def predict_neural(m,r):
 t=tokens(r);a=[];b=[]
 # Overlap context, retain every token. No silent inference truncation.
 for start in range(0,len(t),MAX-32):
  chunk=t[start:start+MAX]
  with torch.inference_mode():p,q=m(torch.from_numpy(encode(chunk))[None,:,:],torch.tensor([len(chunk)]))
  skip=32 if start else 0;a.append(p[0,skip:].softmax(1).numpy());b.append(q[0,skip:].softmax(1).numpy())
  if start+MAX>=len(t):break
 return np.concatenate(a),np.concatenate(b)
def fit_whole(rows):
 v=FeatureUnion([("w",TfidfVectorizer(ngram_range=(1,2),min_df=2,max_features=20000,sublinear_tf=True)),("c",TfidfVectorizer(analyzer="char",ngram_range=(3,5),min_df=3,max_features=25000,sublinear_tf=True))])
 x=v.fit_transform([norm(r["text"]) for r in rows]);y=np.array([[int(d in r["expected"]) for d in D]+[int(r["needs_review"])] for r in rows])
 clf=OneVsRestClassifier(LogisticRegression(C=2,solver="liblinear",max_iter=250,random_state=SEED)).fit(x,y)
 count=LogisticRegression(C=2,max_iter=200,solver="lbfgs",random_state=SEED).fit(x,np.minimum(y[:,:6].sum(1),3))
 return v,clf,count
def whole_probs(m,rows):
 v,clf,c=m;x=v.transform([norm(r["text"]) for r in rows]);return clf.predict_proba(x),align(c,x,4)
def tag_summary(role,dept,minrole,mindept):
 # Count unique actionable departments, not mentions. Keep uncertain tokens as separate evidence.
 active=(role.argmax(1)==R.index("affirmed"))&(role[:,1]>=minrole)
 p=dept[:,1:];b=p.argmax(1);good=active&(p.max(1)>=mindept)
 out=np.zeros(6,bool)
 for d in range(6):
  idx=np.flatnonzero(good&(b==d))
  # Require two adjacent assigned tokens; suppress isolated token mistakes.
  out[d]=bool(len(idx)>1 and (np.diff(idx)==1).any())
 uncertain=(role.argmax(1)==R.index("uncertain"))&(role[:,5]>=minrole)
 return out,bool(uncertain.sum()>=2)
