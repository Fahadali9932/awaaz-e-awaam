"""Frozen encoder probe; train only 7 logistic heads, compare same data."""
import argparse,json,os,resource,time
from pathlib import Path
import numpy as np
import joblib
from bench_common import *
MODELS={
 "minilm":"sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2",
 "e5-small":"intfloat/multilingual-e5-small",
 "distilbert":"distilbert/distilbert-base-multilingual-cased",
 "xlmr":"FacebookAI/xlm-roberta-base",
}
def main(a):
    import torch
    from transformers import AutoModel,AutoTokenizer
    from huggingface_hub import HfApi
    torch.set_num_threads(4);torch.set_num_interop_threads(1);torch.manual_seed(56)
    rows=datasets(a.data);name=MODELS[a.model]
    info=HfApi().model_info(name);rev=info.sha
    assert rev and len(rev)==40
    tokenizer=AutoTokenizer.from_pretrained(name,revision=rev,trust_remote_code=False)
    model=AutoModel.from_pretrained(name,revision=rev,trust_remote_code=False,use_safetensors=True).eval()
    model.requires_grad_(False);assert not any(p.requires_grad for p in model.parameters())
    maxlen=128 if a.model=="minilm" else 256
    prefix="query: " if a.model=="e5-small" else ""
    def encode(texts):
        ins=tokenizer([prefix+t for t in texts],padding=True,truncation=True,max_length=maxlen,return_tensors="pt")
        with torch.inference_mode():
            y=model(**ins).last_hidden_state;mask=ins["attention_mask"].unsqueeze(-1)
            x=(y*mask).sum(1)/mask.sum(1).clamp(min=1);x=torch.nn.functional.normalize(x,p=2,dim=1)
        return x.cpu().numpy()
    def embed(rr,n):
        texts=[r["text"] for r in rr]
        lengths=[len(x) for x in tokenizer([prefix+t for t in texts],add_special_tokens=True,truncation=False,verbose=False)["input_ids"]]
        order=sorted(range(len(texts)),key=lambda i:lengths[i]);out=None
        for k in range(0,len(order),16):
            ids=order[k:k+16];x=encode([texts[i] for i in ids])
            if out is None:out=np.empty((len(texts),x.shape[1]),np.float32)
            out[ids]=x
            if k%800==0:print("V56_EMBED",a.model,n,k,len(order),flush=True)
        assert np.isfinite(out).all()
        return out,{"truncated":sum(x>maxlen for x in lengths),"max_tokens":max(lengths),"mean_tokens":float(np.mean(lengths))}
    start=time.perf_counter();xx={};tok={}
    # Fit on training only; choose thresholds before embedding evaluation domains.
    for n in ("train","cal"):xx[n],tok[n]=embed(rows[n],n)
    heads=fit(xx["train"],labels(rows["train"]));sel=select(rows["cal"],probs(heads,xx["cal"]))
    print("V56_SELECTED",a.model,json.dumps(sel),flush=True)
    pred={}
    for n in DOMAINS:
        if n not in rows:continue
        if n not in xx:xx[n],tok[n]=embed(rows[n],n)
        pred[n]=decide(probs(heads,xx[n]),sel["department_threshold"],sel["review_threshold"])
    a.out.mkdir(parents=True,exist_ok=True)
    joblib.dump({"heads":heads,"model_id":name,"revision":rev,"policy":sel,"max_length":maxlen,"pooling":"attention_mask_mean_l2","prefix":prefix},a.out/"head.joblib",compress=3)
    latency=[];sample=rows["fresh_synthetic"][:40]
    for r in sample[:5]:encode([r["text"]])
    for r in sample[5:]:
        t=time.perf_counter();decide(probs(heads,encode([r["text"]])),sel["department_threshold"],sel["review_threshold"]);latency.append((time.perf_counter()-t)*1000)
    assert not any(p.requires_grad for p in model.parameters())
    report(a.model,rows,pred,a.out,{"model_id":name,"revision":rev,"frozen_encoder":True,"train_rows":len(rows["train"]),"heads":7,"parameters":sum(p.numel() for p in model.parameters()),"weight_bytes":sum(p.numel()*p.element_size() for p in model.parameters()),"tokenization":tok,"max_length":maxlen,"selection":sel,"p95_ms":float(np.percentile(latency,95)),"peak_rss_mib":resource.getrusage(resource.RUSAGE_SELF).ru_maxrss/1024,"elapsed_seconds":time.perf_counter()-start,"human_verified":0,"release_eligible":False,"limitations":["Frozen mean-pooling probe, not fine-tuned model. Short CPU latency sample; not deployment benchmark. Diagnostic domains previously seen in campaign history. Fresh synthetic still reuses generator."]})
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("--model",choices=MODELS,required=True)
    for n in ("data","out"):p.add_argument("--"+n,type=Path,required=True)
    main(p.parse_args())
