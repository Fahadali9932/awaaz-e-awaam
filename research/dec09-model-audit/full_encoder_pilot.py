"""Bounded E5 full-encoder pilot; archived synthetic supervision, no live routing."""
import os,json,time,random,hashlib,collections,re,unicodedata
from pathlib import Path
import numpy as np,torch
from torch import nn
from torch.nn import functional as F
from transformers import AutoModel,AutoTokenizer
from huggingface_hub import HfApi
ROOT=Path(os.environ["RUNNER_TEMP"]);OUT=Path("full-encoder-pilot");OUT.mkdir(exist_ok=True)
D=["kelectric","kmc","kwsc","ssgc","sswmb","sbca"]
ST=["context","active","negated","resolved","consequence","uncertain","out_of_scope"]
SEED=5709;MAX=256;BATCH=8
random.seed(SEED);torch.manual_seed(SEED);torch.set_num_threads(4);torch.set_num_interop_threads(1)
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def rows(p):return [json.loads(x) for x in p.read_text(encoding="utf-8").splitlines() if x.strip()]
def write(n,x):(OUT/(n+".json")).write_text(json.dumps(x,indent=2,ensure_ascii=False)+"\n",encoding="utf-8")
def key(s):return re.sub(r"\d+","0"," ".join(unicodedata.normalize("NFKC",s).casefold().split()))
def load(n):
 p=ROOT/"data"/(n+".jsonl");m=json.loads((ROOT/"data/manifest.json").read_text())["splits"][n];assert sha(p)==m["sha256"];a=rows(p);assert len(a)==m["rows"];return a
train_all=load("train");cal=load("cal");fresh=load("fresh_synthetic")
assert not {key(r["text"]) for r in train_all}&{key(r["text"]) for r in cal+fresh}
def fam(rr):return {s["family"] for r in rr for s in r.get("spans",[]) if "family" in s}
assert not fam(train_all)&fam(cal+fresh),"family leakage"
groups=collections.defaultdict(list)
for r in train_all:groups[r["bucket"]].append(r)
rng=random.Random(SEED)
# Round-robin across category and label combination; no new synthetic rows.
train=[]
for k,g in sorted(groups.items()):
 sub=collections.defaultdict(list)
 for r in g:sub[tuple(sorted(r["expected"]))].append(r)
 for v in sub.values():rng.shuffle(v)
 picked=[]
 while len(picked)<48 and any(sub.values()):
  for label in sorted(sub):
   if sub[label] and len(picked)<48:picked.append(sub[label].pop())
 train.extend(picked)
rng.shuffle(train)
name="intfloat/multilingual-e5-small";rev=HfApi().model_info(name).sha;assert len(rev)==40
tok=AutoTokenizer.from_pretrained(name,revision=rev,trust_remote_code=False,use_fast=True);assert tok.is_fast
class Model(nn.Module):
 def __init__(self):
  super().__init__();self.encoder=AutoModel.from_pretrained(name,revision=rev,trust_remote_code=False,use_safetensors=True);h=self.encoder.config.hidden_size
  self.route=nn.Linear(h,7);self.state=nn.Linear(h,len(ST));self.owner=nn.Linear(h,6)
 def forward(self,b):
  x=self.encoder(**b).last_hidden_state;mask=b["attention_mask"].unsqueeze(-1)
  pooled=(x*mask).sum(1)/mask.sum(1).clamp(min=1)
  return self.route(pooled),self.state(x),self.owner(x)
def encode(rr,supervise=False):
 prefix="query: ";texts=[prefix+r["text"] for r in rr]
 b=tok(texts,padding=True,truncation=True,max_length=MAX,return_tensors="pt",return_offsets_mapping=True);off=b.pop("offset_mapping")
 y=torch.tensor([[float(d in r["expected"] and not r["review"]) for d in D]+[float(r["review"])] for r in rr])
 role=torch.full(off.shape[:2],-100,dtype=torch.long);owner=role.clone()
 if supervise:
  for i,r in enumerate(rr):
   spans=[];pos=0
   for s in r.get("spans",[]):
    st=r["text"].find(s["text"],pos)
    if st<0:raise ValueError("unaligned source annotation")
    en=st+len(s["text"]);pos=en;spans.append((st+len(prefix),en+len(prefix),s))
   for j,(a,z) in enumerate(off[i].tolist()):
    if z<=a or z<=len(prefix):continue
    role[i,j]=0
    hit=max(spans,key=lambda s:max(0,min(z,s[1])-max(a,s[0])),default=None)
    if hit and min(z,hit[1])>max(a,hit[0]):
     s=hit[2];role[i,j]=ST.index(s["state"]) if s["state"] in ST else -100
     if s.get("dept") in D:owner[i,j]=D.index(s["dept"])
 return b,y,role,owner
def loss(m,rr):
 b,y,s,o=encode(rr,True);p,a,d=m(b)
 l=F.binary_cross_entropy_with_logits(p,y)
 if (s!=-100).any():l=l+.35*F.cross_entropy(a.reshape(-1,len(ST)),s.flatten(),ignore_index=-100)
 if (o!=-100).any():l=l+.35*F.cross_entropy(d.reshape(-1,6),o.flatten(),ignore_index=-100)
 return l
def predict(m,rr):
 m.eval();ans=[]
 with torch.inference_mode():
  for k in range(0,len(rr),16):
   b,*_=encode(rr[k:k+16]);ans.extend(m(b)[0].sigmoid().tolist())
 return np.array(ans)
def decide(p,t,rt):
 ds=sorted(d for d,v in zip(D,p[:6]) if v>=t);hold=p[6]>=rt or not 1<=len(ds)<=2
 return [] if hold else ds, bool(hold)
def stats(rr,pp,t,rt):
 rec=[]
 for r,p in zip(rr,pp):
  ds,hold=decide(p,t,rt);correct=hold==bool(r["review"]) and (hold or ds==sorted(r["expected"]))
  rec.append((correct,hold,bool(r["review"]),r.get("bucket","unknown")))
 def f(a):
  n=len(a);auto=sum(not x[1] for x in a);ca=sum(x[0] and not x[1] for x in a);rev=sum(x[2] for x in a);mr=sum(x[2] and not x[1] for x in a);fr=sum(not x[2] and x[1] for x in a)
  return {"n":n,"correct":sum(x[0] for x in a),"auto":auto,"wrong":auto-ca,"missed_review":mr,"false_review":fr,"precision":ca/max(1,auto),"review_recall":1-mr/max(1,rev),"coverage":(n-rev-fr)/max(1,n-rev)}
 return {"overall":f(rec),"buckets":{k:f([x for x in rec if x[3]==k]) for k in sorted({x[3] for x in rec})}}
# Tiny gradient sanity on train-only subset; discard these weights afterwards.
m=Model();assert all(p.requires_grad for p in m.encoder.parameters())
opt=torch.optim.AdamW(m.parameters(),lr=5e-5);tiny=train[:8];m.eval();before=float(loss(m,tiny).detach())
m.train()
for step in range(12):
 opt.zero_grad();l=loss(m,tiny);assert torch.isfinite(l);l.backward()
 if step==0:
  grads=[float(p.grad.abs().sum()) for p in m.encoder.parameters() if p.grad is not None];assert grads and max(grads)>0
 torch.nn.utils.clip_grad_norm_(m.parameters(),1.);opt.step()
m.eval();after=float(loss(m,tiny).detach());write("sanity",{"before":before,"after":after,"trainable_encoder_parameters":sum(p.numel() for p in m.encoder.parameters()),"gradient_parameter_tensors":len(grads)})
print("PILOT_SANITY",before,after,flush=True);assert after<before*.90,"training sanity failed"
del m,opt
torch.manual_seed(SEED);m=Model();opt=torch.optim.AdamW([{"params":m.encoder.parameters(),"lr":2e-5},{"params":list(m.route.parameters())+list(m.state.parameters())+list(m.owner.parameters()),"lr":5e-4}],weight_decay=.01)
history=[];start=time.monotonic()
for ep in range(2):
 rng.shuffle(train);m.train();ls=[]
 for k in range(0,len(train),BATCH):
  opt.zero_grad();l=loss(m,train[k:k+BATCH]);assert torch.isfinite(l);l.backward();torch.nn.utils.clip_grad_norm_(m.parameters(),1.);opt.step();ls.append(float(l.detach()))
  if k%96==0:print("PILOT_STEP",ep+1,k,len(train),ls[-1],flush=True)
  if time.monotonic()-start>720:break
 history.append({"epoch":ep+1,"steps":len(ls),"loss":float(np.mean(ls))})
 if time.monotonic()-start>720:break
write("training",{"model":name,"revision":rev,"seed":SEED,"train_n":len(train),"buckets":dict(collections.Counter(r["bucket"] for r in train)),"family_overlap":0,"source":"archived synthetic V57 locked data","history":history})
cp=predict(m,cal)
trials=[]
for t in (.35,.45,.5,.55,.65,.75):
 for rt in (.35,.45,.55,.65,.75):
  q=stats(cal,cp,t,rt)["overall"];eligible=q["precision"]>=.90 and q["review_recall"]>=.95 and q["coverage"]>=.40
  trials.append((eligible,q["correct"],q["precision"],t,rt,q))
best=max(trials,key=lambda x:x[:3]);eligible,_,_,t,rt,q=best
write("policy",{"department_threshold":t,"review_threshold":rt,"calibration_gate":eligible,"calibration":q})
# Freeze checkpoint and thresholds before held-out evaluation. No production promotion.
from safetensors.torch import save_file
save_file({k:v.detach().cpu().contiguous().clone() for k,v in m.state_dict().items()},str(OUT/"model.safetensors"))
tok.save_pretrained(OUT/"tokenizer");m.encoder.config.save_pretrained(OUT/"encoder-config")
report={"calibration_gate":eligible,"fresh_synthetic":stats(fresh,predict(m,fresh),t,rt),"limitations":["One bounded training run; synthetic family-disjoint corpus, previously used historical distribution; no independently verified human data.","Full encoder updates plus token-state/owner auxiliary supervision; no explicit directed relation head.","No production approval."]}
ar=rows(ROOT/"challenge/challenge.jsonl");manifest=json.loads((ROOT/"challenge/manifest.json").read_text());assert sha(ROOT/"challenge/challenge.jsonl")==manifest["sha256"] and len(ar)==3000
ar=[{**r,"review":r["needs_review"],"bucket":r["category"]} for r in ar]
report["archived_3000"]=stats(ar,predict(m,ar),t,rt)
write("report",report);print("PILOT_RESULT "+json.dumps(report),flush=True)
