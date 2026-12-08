"""Offline E5 semantic teacher feasibility and compact student experiment.
No live data, remote inference, production deployment or evaluation-driven fitting.
"""
import argparse, hashlib, json, os, pathlib, time, resource
import numpy as np
from scipy.special import expit, logit
from sklearn.linear_model import LogisticRegression, Ridge
from sklearn.feature_extraction.text import HashingVectorizer
from scipy.sparse import hstack
from huggingface_hub import snapshot_download
from tokenizers import Tokenizer
import onnxruntime as ort

REPO="Xenova/multilingual-e5-small"
REV="3acb1fa45c83e69002b1641b37f3cccc132cdd63"
DEPTS=["kelectric","kmc","kwsc","sbca","ssgc","sswmb"]

def digest(path):
    h=hashlib.sha256()
    with open(path,"rb") as f:
        for chunk in iter(lambda:f.read(1024*1024),b""):h.update(chunk)
    return h.hexdigest()

class Encoder:
    def __init__(self):
        directory=pathlib.Path(snapshot_download(repo_id=REPO,revision=REV,allow_patterns=["tokenizer.json","onnx/model_quantized.onnx"]))
        self.hashes={f:digest(directory/f) for f in ["tokenizer.json","onnx/model_quantized.onnx"]}
        self.bytes=(directory/"onnx/model_quantized.onnx").stat().st_size
        self.tokenizer=Tokenizer.from_file(str(directory/"tokenizer.json"))
        self.tokenizer.enable_truncation(max_length=192)
        self.tokenizer.enable_padding(pad_id=1,pad_token="<pad>")
        options=ort.SessionOptions()
        options.intra_op_num_threads=2
        options.inter_op_num_threads=1
        self.session=ort.InferenceSession(str(directory/"onnx/model_quantized.onnx"),sess_options=options,providers=["CPUExecutionProvider"])
        self.inputs={i.name for i in self.session.get_inputs()}
        self.output=self.session.get_outputs()[0].name
        self.truncated=0
    def embed(self, texts):
        result=[]
        for start in range(0,len(texts),24):
            enc=self.tokenizer.encode_batch(["query: "+s for s in texts[start:start+24]])
            ids=np.asarray([e.ids for e in enc],dtype=np.int64)
            mask=np.asarray([e.attention_mask for e in enc],dtype=np.int64)
            data={"input_ids":ids,"attention_mask":mask}
            if "token_type_ids" in self.inputs:data["token_type_ids"]=np.asarray([e.type_ids for e in enc],dtype=np.int64)
            self.truncated+=int(np.sum(mask.sum(axis=1)>=192))
            out=self.session.run([self.output],data)[0]
            if out.ndim!=3:raise ValueError("unexpected encoder output "+str(out.shape))
            pooled=(out*mask[:,:,None]).sum(axis=1)/np.maximum(mask.sum(axis=1)[:,None],1)
            pooled=pooled/np.maximum(np.linalg.norm(pooled,axis=1,keepdims=True),1e-12)
            result.append(pooled.astype(np.float32))
        return np.concatenate(result)
def read(path):
    return json.loads(path.read_text())
def targets(rows):
    return np.asarray([r["targets"] for r in rows],dtype=np.float32)
def probabilities(heads,x):
    return np.stack([h.predict_proba(x)[:,1] for h in heads],axis=1)
def fit_heads(x,y):
    heads=[]
    for i in range(y.shape[1]):
        model=LogisticRegression(C=8,max_iter=500,solver="liblinear",random_state=17,class_weight="balanced")
        model.fit(x,y[:,i]);heads.append(model)
    return heads
def labels(p,threshold,review):
    out=[]
    for v in p:
        active=[DEPTS[i] for i in range(6) if v[i]>=threshold]
        out.append("defer" if v[6]>=review or not 1<=len(active)<=2 else sorted(active))
    return out
def metrics(rows,preds):
    correct=ready=wrong=required=deferred=valid_correct=0
    for row,p in zip(rows,preds):
        expected=row["expected"]
        if isinstance(expected,list):expected=sorted(expected)
        if isinstance(p,list):p=sorted(p)
        hit=p==expected
        correct+=hit
        if expected=="defer":required+=1;deferred+=hit
        if p!="defer":ready+=1;wrong+=not hit;valid_correct+=hit
    n=len(rows)
    return dict(n=n,correct=int(correct),exact=correct/n,ready=int(ready),wrongReady=int(wrong),precision=(ready-wrong)/ready if ready else None,coverage=ready/n,requiredReview=int(required),correctReview=int(deferred),reviewRecall=deferred/required if required else None,validRouteRecall=valid_correct/(n-required) if n>required else None)
def select(rows,prob):
    candidates=[]
    for t in [.25,.35,.45,.5,.55,.65,.75]:
        for u in [.35,.45,.55,.65,.75,.85]:
            m=metrics(rows,labels(prob,t,u))
            candidates.append((m["correct"]-3*m["wrongReady"],m["correct"],-m["wrongReady"],t,u,m))
    _,_,_,t,u,m=max(candidates,key=lambda z:z[:3])
    return dict(active=t,review=u,calibration=m)
def evaluate(rows,prob,config):
    p=labels(prob,config["active"],config["review"])
    result=metrics(rows,p)
    result["byLanguage"]={l:metrics([r for r in rows if r["language"]==l],[v for r,v in zip(rows,p) if r["language"]==l]) for l in sorted({r["language"] for r in rows})}
    result["byBucket"]={l:metrics([r for r in rows if r["bucket"]==l],[v for r,v in zip(rows,p) if r["bucket"]==l]) for l in sorted({r["bucket"] for r in rows})}
    return result,p
def lexical_features(texts):
    word=HashingVectorizer(n_features=32768,analyzer="word",ngram_range=(1,2),alternate_sign=True,lowercase=True,norm="l2",dtype=np.float32,token_pattern=r"(?u)\b\w+\b")
    char=HashingVectorizer(n_features=65536,analyzer="char",ngram_range=(3,5),alternate_sign=True,lowercase=True,norm="l2",dtype=np.float32)
    return hstack([word.transform(texts),char.transform(texts)*.7],format="csr",dtype=np.float32)
def main():
    ap=argparse.ArgumentParser();ap.add_argument("data",type=pathlib.Path);ap.add_argument("output",type=pathlib.Path);args=ap.parse_args()
    args.output.mkdir(parents=True,exist_ok=True)
    manifest=read(args.data/"manifest.json")
    for split in ["train","cal","development","challenge"]:
        if digest(args.data/(split+".json"))!=manifest[split]["sha256"]:raise ValueError("data hash mismatch")
    train=read(args.data/"train.json");cal=read(args.data/"cal.json")
    start=time.monotonic();enc=Encoder();download_seconds=time.monotonic()-start
    print("ENCODER_READY",json.dumps({"repo":REPO,"revision":REV,"bytes":enc.bytes,"hashes":enc.hashes,"seconds":download_seconds}),flush=True)
    # Explicit contrast probes, not training examples or tuning targets.
    probes=[
      ("gas band hai","گیس بند ہے","gas ki supply theek hai"),
      ("bijli nahi aa rahi","بجلی بند ہے","kachra nahi uthaya gaya"),
      ("pani ki pipeline phat gayi","the water main has burst","gas pipe has burst"),
      ("kachra jama hai","کوڑا جمع ہے","sarak par gaddhe hain"),
      ("building ki deewar toot rahi hai","the building wall is damaged","the road surface is damaged"),
      ("gas ka masla nahi hai","there is no gas fault","gas is not coming"),
    ]
    probe_results=[]
    for a,b,c in probes:
        z=enc.embed([a,b,c]);probe_results.append({"anchor":a,"same":b,"contrast":c,"sameSimilarity":float(z[0]@z[1]),"contrastSimilarity":float(z[0]@z[2]),"correctRanking":bool(z[0]@z[1]>z[0]@z[2])})
    print("PROBES",json.dumps(probe_results,ensure_ascii=False),flush=True)
    start=time.monotonic()
    # Whole-complaint targets encode active roles and review requirements.
    # Unit-level examples add explicit denied/resolved/uncertain contrasts.
    tr_text=[r["text"] for r in train];tr_y=targets(train)
    unit_map={}
    for r in train:
        for u in r["units"]:
            k=u["text"]
            if k in unit_map and unit_map[k]!=u["targets"]:raise ValueError("conflicting unit label")
            unit_map[k]=u["targets"]
    # Bound pilot cost; deterministic diverse unit sampling.
    unit_text=sorted(unit_map,key=lambda x:hashlib.sha256(x.encode()).hexdigest())[:1200]
    fit_text=tr_text+unit_text
    fit_y=np.concatenate([tr_y,np.asarray([unit_map[t] for t in unit_text],dtype=np.float32)])
    fit_x=enc.embed(fit_text);cal_x=enc.embed([r["text"] for r in cal])
    heads=fit_heads(fit_x,fit_y)
    teacher_cal=probabilities(heads,cal_x)
    teacher_conf=select(cal,teacher_cal)
    print("TEACHER_CALIBRATION",json.dumps(teacher_conf),flush=True)
    # Bounded sparse student: supervised heads plus teacher-logit ridge.
    # Use only training representations; never generate teacher pseudo-labels
    # on the held-out evaluation set for fitting.
    lexical_train=lexical_features(fit_text);lexical_cal=lexical_features([r["text"] for r in cal])
    hard=fit_heads(lexical_train,fit_y)
    soft=probabilities(heads,fit_x)
    ridge=Ridge(alpha=2.0,solver="lsqr",tol=1e-4)
    ridge.fit(lexical_train,logit(np.clip(soft,.001,.999)))
    def student(x):return .6*probabilities(hard,x)+.4*expit(ridge.predict(x))
    student_conf=select(cal,student(lexical_cal))
    hard_conf=select(cal,probabilities(hard,lexical_cal))
    training_seconds=time.monotonic()-start
    print("STUDENT_CALIBRATION",json.dumps(student_conf),flush=True)
    # Read held-out data after fitting and threshold selection.
    result={}
    for split in ["development","challenge"]:
        rows=read(args.data/(split+".json"));texts=[r["text"] for r in rows]
        t=time.monotonic();x=enc.embed(texts);encoder_seconds=time.monotonic()-t
        lx=lexical_features(texts)
        result[split]={"v11":metrics(rows,[r["v11"] for r in rows]),"v4":metrics(rows,[r["v4"] for r in rows]),"teacher":evaluate(rows,probabilities(heads,x),teacher_conf)[0],"hardStudent":evaluate(rows,probabilities(hard,lx),hard_conf)[0],"distilledStudent":evaluate(rows,student(lx),student_conf)[0],"encoderSeconds":encoder_seconds}
        print("EVALUATION",split,json.dumps({k:{x:v[x] for x in ("n","correct","exact","precision","reviewRecall","coverage")} for k,v in result[split].items() if isinstance(v,dict)}),flush=True)
    arrays={"hard_w":np.stack([h.coef_[0] for h in hard]).astype(np.float32),"hard_b":np.array([h.intercept_[0] for h in hard],dtype=np.float32),"soft_w":ridge.coef_.astype(np.float32),"soft_b":ridge.intercept_.astype(np.float32)}
    np.savez_compressed(args.output/"student.npz",**arrays)
    report={"scope":"offline semantic feasibility; synthetic graph labels; previously inspected Phase B datasets, no independent human labels","manifest":manifest,"encoder":{"repo":REPO,"revision":REV,"fileHashes":enc.hashes,"bytes":enc.bytes,"downloadSeconds":download_seconds,"truncatedSequences":enc.truncated},"probes":probe_results,"training":{"complaints":len(train),"units":len(unit_text),"calibration":len(cal),"seconds":training_seconds},"teacherThreshold":teacher_conf,"studentThreshold":student_conf,"hardThreshold":hard_conf,"results":result,"studentArtifactBytes":(args.output/"student.npz").stat().st_size,"studentUncompressedWeightBytes":sum(a.nbytes for a in arrays.values()),"peakProcessRssKiB":resource.getrusage(resource.RUSAGE_SELF).ru_maxrss,"productionAuthorized":False}
    (args.output/"report.json").write_text(json.dumps(report,ensure_ascii=False,indent=2))
    print("V5_REPORT",json.dumps(report,ensure_ascii=False),flush=True)
if __name__=="__main__":main()
