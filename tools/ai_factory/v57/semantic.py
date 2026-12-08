"""3B frozen six-class diagnostic; 3D matched frozen versus last-block tuning.
All choices fixed before reading evaluation labels. No automatic promotion."""
import argparse,time,resource
from common import *
import torch,joblib
from transformers import AutoModel,AutoTokenizer
from encoder_probe import MODELS
from bench_common import probs
from torch import nn
def main(a):
    torch.set_num_threads(4);torch.set_num_interop_threads(1);torch.manual_seed(57)
    rr=data(a.data);saved=joblib.load(a.previous/"head.joblib");name=MODELS[a.model];rev=saved["revision"]
    assert saved["model_id"]==name and len(rev)==40
    tok=AutoTokenizer.from_pretrained(name,revision=rev,trust_remote_code=False)
    model=AutoModel.from_pretrained(name,revision=rev,trust_remote_code=False,use_safetensors=True)
    maxlen=saved["max_length"];prefix=saved["prefix"];model.eval();model.requires_grad_(False)
    def inputs(texts):return tok([prefix+t for t in texts],padding=True,truncation=True,max_length=maxlen,return_tensors="pt")
    def features(x):
        y=model(**x).last_hidden_state;mask=x["attention_mask"].unsqueeze(-1)
        return torch.nn.functional.normalize((y*mask).sum(1)/mask.sum(1).clamp(min=1),dim=1)
    def emb(rows):
        texts=[x["text"] for x in rows];lens=[len(z) for z in tok([prefix+t for t in texts],truncation=False,verbose=False)["input_ids"]];order=sorted(range(len(rows)),key=lambda i:lens[i]);out=None
        with torch.inference_mode():
            for k in range(0,len(order),16):
                ids=order[k:k+16];x=features(inputs([texts[i] for i in ids])).numpy()
                if out is None:out=np.empty((len(rows),x.shape[1]),np.float32)
                out[ids]=x
        return out,{"truncated":sum(x>maxlen for x in lens),"mean_subwords_per_word":sum(lens)/max(1,sum(len(t.split()) for t in texts)),"max_tokens":max(lens)}
    single=rr["single_train"];sx,_=emb(single);sy=np.array([DEPTS.index(r["expected"][0]) for r in single])
    probe=train_lr(sx,sy);force={};raw={};token={}
    # Stage 3B evaluation domains from V56 are historical diagnostics.
    for n in DOMAINS:
        if n not in rr or n=="fresh_authored":continue
        rows=single_rows(rr[n])
        if not rows:continue
        x,token[n]=emb(rows);force[n]=forced(rows,expanded_probs(probe,x,6));raw[n]=forced(rows,probs(saved["heads"],x)[:,:6])
    diag={"model":a.model,"frozen_six_class":force,"v56_head_without_review":raw,"tokenization":token,"revision":rev,"train_count":len(single)}
    a.out.mkdir(parents=True,exist_ok=True);(a.out/"diagnostic.json").write_text(json.dumps(diag,indent=2))
    print("V57_DIAGNOSTIC",a.model,json.dumps({"six_class":{k:v["metrics"]["all"]["accuracy"] for k,v in force.items()},"v56_raw":{k:v["metrics"]["all"]["accuracy"] for k,v in raw.items()},"tokenization":token}),flush=True)
    # Stage 3D: all four get the same matched direct route probe. E5 and XLM-R
    # also get partial fine-tuning, chosen a priori as complementary candidates.
    xtr,_=emb(rr["train"]);xca,_=emb(rr["cal"]);y=np.array([target(r) for r in rr["train"]])
    lr=train_lr(xtr,y);sel=policy(rr["cal"],expanded_probs(lr,xca,22))
    print("V57_POLICY",a.model+"-frozen",json.dumps(sel),flush=True)
    # Fine-tuning never reads test labels. Fixed two epochs, final block only.
    tuned=a.model in ("e5-small","xlmr")
    if tuned:
        layer=model.encoder.layer[-1];layer.requires_grad_(True)
        head=nn.Linear(model.config.hidden_size,22)
        optimizer=torch.optim.AdamW([{"params":layer.parameters(),"lr":2e-5},{"params":head.parameters(),"lr":1e-3}],weight_decay=.01)
        counts=np.bincount(y,minlength=22);weight=np.sqrt(len(y)/(22*np.maximum(counts,1)));weight=torch.tensor(weight,dtype=torch.float32)
        lossfn=nn.CrossEntropyLoss(weight=weight)
        rng=np.random.default_rng(57)
        # Keep all encoder layers in eval mode, except trainable final block.
        for ep in range(2):
            model.eval();layer.train();head.train();losses=[]
            perm=rng.permutation(len(y))
            for k in range(0,len(y),12):
                ids=perm[k:k+12];batch=inputs([rr["train"][i]["text"] for i in ids]);optimizer.zero_grad(set_to_none=True)
                logits=head(features(batch));loss=lossfn(logits,torch.tensor(y[ids],dtype=torch.long));assert torch.isfinite(loss)
                loss.backward();torch.nn.utils.clip_grad_norm_(list(layer.parameters())+list(head.parameters()),1.);optimizer.step();losses.append(float(loss.detach()))
                if k%600==0:print("V57_TRAIN",a.model,ep+1,k,len(y),float(loss.detach()),flush=True)
            print("V57_EPOCH",a.model,ep+1,float(np.mean(losses)),flush=True)
        model.eval();head.eval()
        def tuned_probs(x): 
            with torch.inference_mode():return torch.softmax(head(torch.from_numpy(x)),dim=1).numpy()
        tca,_=emb(rr["cal"]);tsel=policy(rr["cal"],tuned_probs(tca))
        print("V57_POLICY",a.model+"-tuned",json.dumps(tsel),flush=True)
        torch.save({"last_block":layer.state_dict(),"head":head.state_dict(),"model_id":name,"revision":rev,"policy":tsel,"max_length":maxlen,"prefix":prefix},a.out/"partial_tuned.pt")
        tp={};tf={}
        for n in DOMAINS:
            if n not in rr:continue
            x=tca if n=="cal" else emb(rr[n])[0];p=tuned_probs(x);tp[n]=routes(p,tsel["threshold"],tsel["margin"]);ix=[i for i,r in enumerate(rr[n]) if r["bucket"]=="single" and not r["review"] and len(r["expected"])==1]
            tf[n]=forced([rr[n][i] for i in ix],p[ix,:6])
        ts=[]
        for r in rr["fresh_synthetic"][:20]:
            st=time.perf_counter();tuned_probs(emb([r])[0]);ts.append((time.perf_counter()-st)*1000)
        output(a.model+"-tuned",rr,tp,tf,tsel,a.out/"tuned",{"revision":rev,"train_rows":len(y),"trainable_encoder_parameters":sum(p.numel() for p in layer.parameters()),"p95_ms":float(np.percentile(ts[3:],95)),"peak_rss_mib":resource.getrusage(resource.RUSAGE_SELF).ru_maxrss/1024,"epochs":2})
        # Reload identical frozen checkpoint for frozen integrated test; never reuse tuned embeddings.
        del optimizer,head,layer,model
        model=AutoModel.from_pretrained(name,revision=rev,trust_remote_code=False,use_safetensors=True).eval();model.requires_grad_(False)
    pp={};ff={}
    for n in DOMAINS:
        if n not in rr:continue
        x=xca if n=="cal" else emb(rr[n])[0];p=expanded_probs(lr,x,22);pp[n]=routes(p,sel["threshold"],sel["margin"]);ix=[i for i,r in enumerate(rr[n]) if r["bucket"]=="single" and not r["review"] and len(r["expected"])==1]
        ff[n]=forced([rr[n][i] for i in ix],expanded_probs(probe,x[ix],6)) if ix else {}
    ts=[]
    for r in rr["fresh_synthetic"][:20]:
        st=time.perf_counter();expanded_probs(lr,emb([r])[0],22);ts.append((time.perf_counter()-st)*1000)
    output(a.model+"-frozen",rr,pp,ff,sel,a.out/"frozen",{"revision":rev,"train_rows":len(y),"p95_ms":float(np.percentile(ts[3:],95)),"peak_rss_mib":resource.getrusage(resource.RUSAGE_SELF).ru_maxrss/1024,"frozen_encoder":True})
    joblib.dump({"six_class_probe":probe,"route_probe":lr,"revision":rev,"model_id":name,"policy":sel},a.out/"frozen_probes.joblib",compress=3)
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("--model",choices=MODELS,required=True)
    for k in ("data","previous","out"):p.add_argument("--"+k,type=Path,required=True)
    main(p.parse_args())
