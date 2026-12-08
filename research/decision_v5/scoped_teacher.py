"""Second semantic experiment: learn ownership and assertion roles separately.
The graph engine remains authoritative on unsafe scopes; student is offline only.
"""
import argparse, json, pathlib, time, resource
import numpy as np
from scipy.special import softmax
from sklearn.linear_model import LogisticRegression, Ridge
from semantic_pilot import Encoder, digest, read, lexical_features, metrics, DEPTS

ROLES=["active","context","denied","resolved","uncertain"]
def fit(x,labels):
    h=LogisticRegression(C=6,max_iter=500,solver="lbfgs",random_state=17,class_weight="balanced")
    h.fit(x,labels)
    return h
def ridge_distill(x,teacher_probs):
    logp=np.log(np.clip(teacher_probs,1e-5,1.0))
    reg=Ridge(alpha=1.5,solver="lsqr",tol=1e-4)
    reg.fit(x,logp)
    return reg
def mix(hard,soft,x):
    return .6*hard.predict_proba(x)+.4*softmax(soft.predict(x),axis=1)
def pred(p,classes):
    i=int(np.argmax(p));return str(classes[i]),float(p[i])
def classify_oracle(rows,lookup,owner,role,owner_classes,role_classes):
    n=oc=rc=both=0
    for r in rows:
        for u in r["oracle"]:
            if u["normal"] not in lookup:continue
            i=lookup[u["normal"]];o=pred(owner[i],owner_classes)[0];a=pred(role[i],role_classes)[0]
            n+=1;oc+=o==u["dept"];rc+=a==u["role"];both+=o==u["dept"] and a==u["role"]
    return dict(n=n,ownerCorrect=int(oc),roleCorrect=int(rc),bothCorrect=int(both),ownerAccuracy=oc/n if n else None,roleAccuracy=rc/n if n else None,jointAccuracy=both/n if n else None)
def make_lookup(rows,enc,teacher_owner,teacher_role,hard_owner,hard_role,soft_owner,soft_role):
    texts=set()
    for r in rows:
        for u in r["oracle"]:texts.add(u["normal"])
        for u in r["fragments"]:texts.add(u["text"])
        for u in r["scopes"]:texts.add(u["text"])
    texts=sorted(texts);lookup={t:i for i,t in enumerate(texts)}
    x=enc.embed(texts);lx=lexical_features(texts)
    return lookup,{"teacher":(teacher_owner.predict_proba(x),teacher_role.predict_proba(x)),"hard":(hard_owner.predict_proba(lx),hard_role.predict_proba(lx)),"distilled":(mix(hard_owner,soft_owner,lx),mix(hard_role,soft_role,lx))}
def route(row,lookup,owner,role,oc,rc,conf,policy):
    graph=row["graph"]
    base=graph["departments"] if graph["state"]=="ready" else "defer"
    if policy=="graph":return base
    # Use exact graph results unless a high-confidence semantic assertion
    # contradicts an active scope's role or its unique owner. Do not turn
    # ordinary language model disagreement into a new route.
    if base!="defer":
        if policy in ("veto","hybrid"):
            for s in row["scopes"]:
                if s["role"]!="active" or len(s["owners"])!=1:continue
                i=lookup[s["text"]];o,op=pred(owner[i],oc);r,rp=pred(role[i],rc)
                if (r in ("denied","resolved","uncertain") and rp>=conf["role"]) or (r=="active" and rp>=conf["role"] and op>=conf["owner"] and o not in s["owners"]):
                    return "defer"
        return base
    if policy not in ("recover","hybrid"):return "defer"
    # Only recover a scope whose deterministic parse contains one named
    # owner but no compatible recognized fault. Never override uncertainty,
    # causal ambiguity, independent-group gaps, or the two-department cap.
    if graph["reason"]!="NO_ACTIVE_ISSUE":return "defer"
    selected=set()
    for s in row["scopes"]:
        if s["role"] in ("denied","resolved","consequence"):continue
        i=lookup[s["text"]];o,op=pred(owner[i],oc);r,rp=pred(role[i],rc)
        if r=="context" and rp>=conf["role"]:continue
        if s["role"]=="context" and not s["owners"] and not any(k in s["text"] for k in ("fault","leak","damaged","stopped","missing","unauthorized")):continue
        if len(s["owners"])==1 and r=="active" and rp>=conf["role"] and op>=conf["owner"] and o==s["owners"][0]:selected.add(o)
        else:return "defer"
    return sorted(selected) if 1<=len(selected)<=2 else "defer"
def evaluate(rows,lookup,ps,oc,rc,conf,policy):
    owner,role=ps
    p=[route(r,lookup,owner,role,oc,rc,conf,policy) for r in rows]
    return metrics(rows,p)
def main():
    ap=argparse.ArgumentParser();ap.add_argument("data",type=pathlib.Path);ap.add_argument("output",type=pathlib.Path);args=ap.parse_args();args.output.mkdir(parents=True,exist_ok=True)
    manifest=read(args.data/"manifest.json")
    for name in ("units","cal","development","challenge"):
        if digest(args.data/(name+".json"))!=manifest[name]["sha256"]:raise ValueError("hash mismatch")
    units=read(args.data/"units.json");cal=read(args.data/"cal.json")
    enc=Encoder();start=time.monotonic()
    texts=[u["normal"] for u in units];x=enc.embed(texts);lx=lexical_features(texts)
    owner_mask=np.array([u["dept"] is not None for u in units])
    owner_y=np.array([u["dept"] for u in units if u["dept"] is not None]);role_y=np.array([u["role"] for u in units])
    to=fit(x[owner_mask],owner_y);tr=fit(x,role_y)
    ho=fit(lx[owner_mask],owner_y);hr=fit(lx,role_y)
    so=ridge_distill(lx[owner_mask],to.predict_proba(x[owner_mask]));sr=ridge_distill(lx,tr.predict_proba(x))
    if list(to.classes_)!=list(ho.classes_) or list(tr.classes_)!=list(hr.classes_):raise ValueError("class ordering")
    cal_lookup,cal_ps=make_lookup(cal,enc,to,tr,ho,hr,so,sr)
    cal_oracle={k:classify_oracle(cal,cal_lookup,*p,to.classes_,tr.classes_) for k,p in cal_ps.items()}
    trials=[]
    for kind in ("teacher","hard","distilled"):
        for policy in ("graph","veto","recover","hybrid"):
            for owner in (.7,.8,.9,.95):
                for role in (.7,.8,.9,.95):
                    conf={"owner":owner,"role":role}
                    m=evaluate(cal,cal_lookup,cal_ps[kind],to.classes_,tr.classes_,conf,policy)
                    trials.append({"kind":kind,"policy":policy,"conf":conf,"metrics":m})
    def rank(z):m=z["metrics"];return m["correct"]-5*m["wrongReady"],m["correct"],-m["wrongReady"],z["policy"]=="graph"
    best=max(trials,key=rank);best_student=max([z for z in trials if z["kind"]=="distilled"],key=rank)
    print("SCOPED_CALIBRATION",json.dumps({"oracle":cal_oracle,"best":best,"bestStudent":best_student}),flush=True)
    result={}
    for name in ("development","challenge"):
        rows=read(args.data/(name+".json"))
        lookup,ps=make_lookup(rows,enc,to,tr,ho,hr,so,sr)
        oracle={k:classify_oracle(rows,lookup,*p,to.classes_,tr.classes_) for k,p in ps.items()}
        result[name]={"graph":evaluate(rows,lookup,ps["teacher"],to.classes_,tr.classes_,best["conf"],"graph"),"selected":evaluate(rows,lookup,ps[best["kind"]],to.classes_,tr.classes_,best["conf"],best["policy"]),"distilledHybrid":evaluate(rows,lookup,ps["distilled"],to.classes_,tr.classes_,best_student["conf"],best_student["policy"]),"oracleScopeDiagnostic":oracle}
        print("SCOPED_RESULT",name,json.dumps(result[name]),flush=True)
    arrays={"owner_hard_w":ho.coef_.astype(np.float32),"owner_hard_b":ho.intercept_.astype(np.float32),"role_hard_w":hr.coef_.astype(np.float32),"role_hard_b":hr.intercept_.astype(np.float32),"owner_soft_w":so.coef_.astype(np.float32),"owner_soft_b":so.intercept_.astype(np.float32),"role_soft_w":sr.coef_.astype(np.float32),"role_soft_b":sr.intercept_.astype(np.float32)}
    np.savez_compressed(args.output/"scoped-student.npz",**arrays)
    report={"scope":"atomic ownership/role supervision; inspected synthetic development sets; oracle scope diagnostic is not end-to-end accuracy","manifest":manifest,"teacherRevision":enc.hashes,"trainingUnits":len(units),"trainingSeconds":time.monotonic()-start,"calibrationOracle":cal_oracle,"selected":best,"selectedStudent":best_student,"results":result,"studentCompressedBytes":(args.output/"scoped-student.npz").stat().st_size,"studentUncompressedBytes":sum(a.nbytes for a in arrays.values()),"peakRssKiB":resource.getrusage(resource.RUSAGE_SELF).ru_maxrss,"productionAuthorized":False}
    (args.output/"scoped-report.json").write_text(json.dumps(report,indent=2));print("SCOPED_REPORT",json.dumps(report),flush=True)
if __name__=="__main__":main()
