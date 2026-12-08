"""Small contextual convolutional encoder, supervised scope labels and contrastive routing loss."""
import argparse,hashlib,importlib.util,itertools,json,math,random,re,sys,time,zlib
from pathlib import Path
from collections import Counter,defaultdict
from functools import lru_cache
import numpy as np
import joblib
import torch
from torch import nn
import torch.nn.functional as F
BASE=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location("v48_training",BASE/"v48"/"train.py")
v48=importlib.util.module_from_spec(spec);sys.modules[spec.name]=v48;spec.loader.exec_module(v48)
BalancedCandidate=v48.BalancedCandidate
Candidate=v48.Candidate
from router import DEPTS
from evaluate import score,finish
STATES=["context","consequence","uncertain","out_of_scope"]+[f"{s}:{d}" for s in ("active","negated","resolved") for d in DEPTS]
SID={s:i for i,s in enumerate(STATES)}
ACTIVE=[SID["active:"+d] for d in DEPTS]
WORD=16384;SUB=8192;MAXLEN=256;BATCH=150
TOKEN=re.compile(r"\w+|[^\w\s]",re.UNICODE)
@lru_cache(maxsize=120000)
def token_ids(w):
    w=w.lower()
    def h(x,n):return 1+zlib.crc32(x.encode("utf-8"))%(n-1)
    padded="<"+w+">"
    grams=[padded[i:i+3] for i in range(max(1,len(padded)-2))]
    # First, last and central character trigrams plus the full prefix/suffix.
    features=[grams[0],grams[len(grams)//2],grams[-1],padded[:5],padded[-5:]]
    return (h(w,WORD),*(h(x,SUB) for x in features))
def label(q):
    s=q["state"];d=q.get("dept")
    return SID.get(s+":"+d if d and s in ("active","negated","resolved") else s,0)
def encode(text,spans=None):
    matches=list(TOKEN.finditer(text))[:MAXLEN];ids=[token_ids(m.group()) for m in matches];y=[0]*len(ids);bound=[0]*len(ids)
    if spans:
        pos=0;intervals=[]
        for q in spans:
            t=q["text"];start=text.lower().find(t.lower(),pos)
            if start<0:raise ValueError("span alignment failed")
            end=start+len(t);intervals.append((start,end,label(q)));pos=end
        j=0;last=-1
        for i,m in enumerate(matches):
            while j<len(intervals) and m.start()>=intervals[j][1]:j+=1
            if j<len(intervals) and intervals[j][0]<=m.start()<intervals[j][1]:
                y[i]=intervals[j][2];bound[i]=int(j!=last);last=j
    return ids,y,bound
def batch(rows,training=False):
    encoded=[encode(r["text"],r.get("spans") if training else None) for r in rows]
    length=max(1,max(len(e[0]) for e in encoded));n=len(rows)
    x=np.zeros((n,length,6),dtype=np.int64);mask=np.zeros((n,length),dtype=bool)
    y=np.full((n,length),-100,dtype=np.int64);boundary=np.full((n,length),-100,dtype=np.int64);route=np.zeros((n,7),dtype=np.float32)
    for i,(r,(ids,labels,bounds)) in enumerate(zip(rows,encoded)):
        k=len(ids)
        if k:x[i,:k]=ids;mask[i,:k]=True;y[i,:k]=labels;boundary[i,:k]=bounds
        if training:
            for d in r["expected"]:route[i,list(DEPTS).index(d)]=1
            route[i,6]=int(r["review"])
    return tuple(torch.from_numpy(a) for a in (x,mask,y,boundary,route))
class ContextNet(nn.Module):
    def __init__(self):
        super().__init__()
        self.words=nn.Embedding(WORD,40,padding_idx=0)
        self.sub=nn.Embedding(SUB,16,padding_idx=0)
        self.input=nn.Linear(56,64)
        self.convs=nn.ModuleList([nn.Conv1d(64,64,3,padding=d,dilation=d) for d in (1,2,4,8)])
        self.norms=nn.ModuleList([nn.LayerNorm(64) for _ in self.convs])
        self.dropout=nn.Dropout(.12)
        self.state=nn.Linear(64,len(STATES))
        self.boundary=nn.Linear(64,2)
        self.route=nn.Sequential(nn.Linear(128,64),nn.GELU(),nn.Dropout(.12),nn.Linear(64,7))
    def forward(self,x,mask):
        maskf=mask.unsqueeze(-1).float()
        h=self.input(torch.cat([self.words(x[:,:,0]),self.sub(x[:,:,1:]).mean(dim=2)],dim=-1))*maskf
        for conv,norm in zip(self.convs,self.norms):
            h=norm(h+self.dropout(F.gelu(conv(h.transpose(1,2)).transpose(1,2))))*maskf
        mean=(h*maskf).sum(1)/maskf.sum(1).clamp_min(1)
        mx=h.masked_fill(~mask.unsqueeze(-1),-10000).max(1).values
        mx=torch.where(mask.any(1,keepdim=True),mx,torch.zeros_like(mx))
        return self.state(h),self.boundary(h),self.route(torch.cat([mean,mx],dim=-1))
def train_batch(model,opt,rows):
    x,mask,y,bound,route=batch(rows,True);opt.zero_grad(set_to_none=True)
    state,bd,logits=model(x,mask)
    weight=torch.tensor([.40,1.15,1.35,1.35]+[1.0]*6+[1.3]*12)
    ce=F.cross_entropy(state.reshape(-1,len(STATES)),y.flatten(),weight=weight,ignore_index=-100)
    bl=F.cross_entropy(bd.reshape(-1,2),bound.flatten(),weight=torch.tensor([.6,2.0]),ignore_index=-100)
    rl=F.binary_cross_entropy_with_logits(logits,route,pos_weight=torch.tensor([2.5]*6+[1.5]))
    groups=defaultdict(list)
    for i,r in enumerate(rows):
        if r.get("pair") is not None:groups[r["pair"]].append(i)
    pairs=[v for v in groups.values() if len(v)==2]
    if pairs:
        a=torch.tensor([p[0] for p in pairs]);b=torch.tensor([p[1] for p in pairs])
        diff=route[a]-route[b];changed=diff.abs()>0
        delta=(logits[a]-logits[b])*diff
        contrast=(F.relu(.65-delta)*changed).sum()/changed.sum().clamp_min(1)
    else:contrast=logits.sum()*0
    loss=ce+.18*bl+.85*rl+.30*contrast
    if not torch.isfinite(loss):raise RuntimeError("nonfinite training loss")
    loss.backward();nn.utils.clip_grad_norm_(model.parameters(),2.0);opt.step()
    return float(loss.detach()),float(contrast.detach()),len(pairs)
def iter_rows(path,n=BATCH):
    with path.open(encoding="utf-8") as f:
        while True:
            lines=list(itertools.islice(f,n))
            if not lines:break
            yield [json.loads(l) for l in lines]
class NeuralRouter:
    def __init__(self,net,policy=None):
        self.net=net.eval();self.policy=policy or {"token":.35,"route":.38,"review":.65,"combined":.42}
    @torch.no_grad()
    def features(self,texts):
        x,m,*_=batch([{"text":t} for t in texts]);s,bd,r=self.net(x,m)
        p=torch.softmax(s,dim=-1)[:,:,ACTIVE];p=p.masked_fill(~m.unsqueeze(-1),0)
        # Robust peak evidence: require more than a single token where possible.
        top=p.topk(min(3,p.shape[1]),dim=1).values.mean(1)
        route=torch.sigmoid(r)
        return top.numpy(),route.numpy()
    def decide(self,features,policy=None):
        cfg=policy or self.policy;t,r=features
        active=(t>=cfg["token"]) & ((r[:,:6]>=cfg["route"]) | (t>=.78))
        fused=.6*t+.4*r[:,:6]
        active=active|((fused>=cfg["combined"])&(t>=.18)&(r[:,:6]>=.55))
        result=[]
        for row,rv in zip(active,r[:,6]):
            labels=[d for d,b in zip(DEPTS,row) if b]
            reason="OVER_TWO_ACTIVE_DEPARTMENTS" if len(labels)>2 else "LEARNED_REVIEW" if rv>=cfg["review"] else "NO_ACTIVE_ISSUE" if not labels else None
            result.append({"departments":[] if reason else labels,"candidates":labels,"review":bool(reason),"reason":reason})
        return result
    def predict(self,texts):return self.decide(self.features(texts))
def calibrate(net,rows):
    router=NeuralRouter(net);ts=[];rs=[]
    for i in range(0,len(rows),BATCH):
        t,r=router.features([q["text"] for q in rows[i:i+BATCH]]);ts.append(t);rs.append(r)
    feat=(np.concatenate(ts),np.concatenate(rs));best=None
    for token,route,review,combined in itertools.product([.30,.45,.60],[.30,.45],[.55,.75,.90],[.38,.52]):
        cfg={"token":token,"route":route,"review":review,"combined":combined}
        metrics=finish(score(rows,router.decide(feat,cfg)));m=metrics["all"]
        objective=m["accuracy_pct"]+.3*m["review_recall_pct"]+.25*m["auto_precision_pct"]+.12*metrics["bucket:negated"]["accuracy_pct"]+.12*metrics["bucket:resolved"]["accuracy_pct"]
        if best is None or objective>best[0]:best=(objective,cfg,metrics)
    return best
def evaluate(model,path,dest=None):
    groups=defaultdict(Counter);failures=defaultdict(list);samples=[]
    f=dest.open("w") if dest else None
    try:
        for rows in iter_rows(path):
            pred=model.predict([q["text"] for q in rows])
            for k,v in score(rows,pred).items():groups[k].update(v)
            if len(samples)<160:samples.extend(q["text"] for q in rows[::30])
            for q,p in zip(rows,pred):
                if f:f.write(json.dumps({"id":q["id"],**p})+"\n")
                ok=p["review"] if q["review"] else not p["review"] and set(p["departments"])==set(q["expected"])
                if not ok and len(failures[q["bucket"]])<12:failures[q["bucket"]].append({"id":q["id"],"text":q["text"],"expected":q["expected"],"review_required":q["review"],"prediction":p})
    finally:
        if f:f.close()
    lat=[]
    for t in samples[:100]:
        start=time.perf_counter();model.predict([t]);lat.append((time.perf_counter()-start)*1000)
    return {"metrics":finish(groups),"failures":dict(failures),"runtime":{"p50_ms":float(np.median(lat)),"p95_ms":float(np.percentile(lat,95))}}
def concise(result):return {k:v for k,v in result["metrics"].items() if not k.startswith("style:")}
def main(data,previous,olddata,out):
    torch.manual_seed(4901);np.random.seed(4901);random.seed(4901);torch.set_num_threads(4)
    out.mkdir(parents=True,exist_ok=True);net=ContextNet();opt=torch.optim.AdamW(net.parameters(),lr=.002,weight_decay=.01)
    val=[q for rows in iter_rows(data/"cal.jsonl") for q in rows];history=[];best=None;n=0;paircount=0;losses=[];contrasts=[];start=time.perf_counter()
    for rows in iter_rows(data/"train.jsonl"):
        assert len(rows)==150
        assert Counter(q["group"] for q in rows)=={"contrastive":40,"temporal":30,"multi":30,"technical":30,"general":20}
        net.train();loss,contrast,pairs=train_batch(net,opt,rows);losses.append(loss);contrasts.append(contrast);paircount+=pairs;n+=len(rows)
        if n%15000==0:print("V49_PROGRESS",json.dumps({"rows":n,"pairs":paircount,"recent_loss":float(np.mean(losses[-100:])),"recent_contrastive_loss":float(np.mean(contrasts[-100:]))}),flush=True)
        if n in (50000,100000):raise AssertionError("checkpoint must align to batch size")
        if n in (49950,99900,150000):
            objective,cfg,metrics=calibrate(net,val)
            ck=out/f"checkpoint-{n}.pt";torch.save({"weights":net.state_dict(),"policy":cfg,"training_rows":n},ck)
            entry={"rows":n,"pairs":paircount,"policy":cfg,"objective":objective,"calibration":metrics,"seconds":round(time.perf_counter()-start,2),"sha256":hashlib.sha256(ck.read_bytes()).hexdigest()}
            history.append(entry);(out/"history.json").write_text(json.dumps(history,indent=2));print("V49_CHECKPOINT",json.dumps({"rows":n,"pairs":paircount,"objective":objective,"calibration":{k:v["accuracy_pct"] for k,v in metrics.items() if k=="all" or k.startswith("bucket:")},"precision":metrics["all"]["auto_precision_pct"],"review":metrics["all"]["review_recall_pct"]}),flush=True)
            if best is None or objective>best[0]:best=(objective,ck,n)
    assert n==150000 and paircount==20000
    saved=torch.load(best[1],map_location="cpu",weights_only=True);net.load_state_dict(saved["weights"]);router=NeuralRouter(net,saved["policy"])
    print("V49_SELECTED",json.dumps({"rows":best[2],"pairs_seen":paircount,"policy":saved["policy"],"parameters":sum(p.numel() for p in net.parameters()),"checkpoint_bytes":best[1].stat().st_size}),flush=True)
    baseline=joblib.load(previous/"mixed-60000.joblib")
    report={"history":history,"selected_rows":best[2],"final":{},"prior_diagnostic":{},"limitations":["Synthetic compositional labels and 126 authored descriptions; not independently human validated.","Encoder trained from scratch, no generative LLM or pretrained semantic model.","Prior datasets diagnostic only; checkpoint chosen from calibration before final labels are read.","CPU benchmark, research Python artifact only."]}
    for name,m in [("v49",router),("v48",baseline)]:
        r=evaluate(m,data/"test.jsonl",out/f"{name}_final_predictions.jsonl");report["final"][name]=r;print("V49_FINAL",name,json.dumps(concise(r)),flush=True);print("V49_RUNTIME",name,json.dumps(r["runtime"]),flush=True)
    for name,m in [("v49",router),("v48",baseline)]:
        r=evaluate(m,olddata/"test.jsonl");report["prior_diagnostic"][name]=r;print("V49_PRIOR",name,json.dumps(concise(r)),flush=True)
    authored=BASE/"v46"/"authored_holdout.jsonl";report["authored"]=evaluate(router,authored);print("V49_AUTHORED",json.dumps(concise(report["authored"])),flush=True)
    m=report["final"]["v49"]["metrics"];gates={"single_99":m["bucket:single"]["accuracy_pct"]>=99,"dual_95":m["bucket:dual"]["accuracy_pct"]>=95,"review_98":m["all"]["review_recall_pct"]>=98,"precision_98":m["all"]["auto_precision_pct"]>=98,"no_over_two":m["all"]["over_two"]==0}
    report["gates"]=gates;(out/"report.json").write_text(json.dumps(report,indent=2,ensure_ascii=False));print("V49_GATES",json.dumps(gates),flush=True)
if __name__=="__main__":
    p=argparse.ArgumentParser()
    for a in ("data","previous","olddata","out"):p.add_argument("--"+a,type=Path,required=True)
    a=p.parse_args();main(a.data,a.previous,a.olddata,a.out)
