"""3C: annotation audit and fixed training subset; no independent labels invented."""
import sys,json,hashlib,random,collections,re,argparse
from pathlib import Path
BASE=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(BASE/"v56"))
from bench_common import datasets,read,DEPTS
sys.path.insert(0,str(BASE/"v51"))
from contracts import from_annotated,Partition,route,normalized
def mask(t):return re.sub(r"\d+","0",normalized(t))
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def main(a):
    r=datasets(a.data);a.out.mkdir(parents=True,exist_ok=True)
    eligible=[];rejected=[];seen=set()
    for row in r["train"]:
        try:
            c=from_annotated(row,Partition.TRAIN)
            assert c.graph is not None
            q=route(c.graph,.40)
            assert q.review==c.expected.review and (q.review or q.departments==c.expected.departments),"graph-route disagreement"
            m=mask(row["text"]);assert m not in seen,"duplicate"
            seen.add(m);eligible.append(row)
        except (ValueError,AssertionError,KeyError) as e:rejected.append({"id":row["id"],"reason":str(e)})
    rng=random.Random(5701);groups=collections.defaultdict(list)
    for row in eligible:groups[row["bucket"]].append(row)
    for g in groups.values():rng.shuffle(g)
    # Same 2400 maximum cases for every integrated candidate. Preserve all eligible singles,
    # allocate 200 per other bucket; no augmentation or replacement duplicates.
    train=list(groups["single"])+[r for k in sorted(groups) if k!="single" for r in groups[k][:200]]
    assert len(train)>0 and set(x["expected"][0] for x in train if x["bucket"]=="single")==set(DEPTS)
    rng.shuffle(train)
    singles=[x for x in train if x["bucket"]=="single" and not x["review"] and len(x["expected"])==1]
    cal=r["cal"]
    # Screen new examples against all supplied corpus archives as well as V56 pilot.
    prior={mask(x["text"]) for rr in r.values() for x in rr}
    for root in a.prior:
        for f in root.glob("*.jsonl"):
            for row in read(f):
                if isinstance(row.get("text"),str):prior.add(mask(row["text"]))
    fresh=[];excluded=[]
    for row in read(BASE/"v57"/"fresh_authored.jsonl"):
        m=mask(row["text"])
        if m in prior:excluded.append(row["id"]);continue
        prior.add(m);fresh.append(row)
    assert fresh and all(any(x["bucket"]=="single" and x["expected"]==[d] for x in fresh) for d in DEPTS)
    data={"train":train,"single_train":singles,"cal":cal,"fresh_authored":fresh,
          **{k:v for k,v in r.items() if k not in ("train","cal")}}
    manifest={}
    for k,rr in data.items():
        f=a.out/(k+".jsonl");f.write_text("".join(json.dumps(x,ensure_ascii=False)+"\n" for x in rr),encoding="utf-8")
        manifest[k]={"rows":len(rr),"sha256":sha(f),"buckets":dict(collections.Counter(x["bucket"] for x in rr))}
    assert not {mask(x["text"]) for x in train}&{mask(x["text"]) for k,rr in data.items() if k not in ("train","single_train") for x in rr}
    # Existing annotations are synthetic; the consistency check is not independent adjudication.
    info={"splits":manifest,"train_pool":len(r["train"]),"annotation_eligible":len(eligible),"annotation_rejected":rejected,"fresh_excluded":excluded,"archive_unique_numeric_masked":len(prior),"human_verified":0,"independent_ai_annotators":0,"source":"synthetic_graph_consistency_and_assistant_authored_provisional","limitations":["Graph checks verify internal label consistency, not real department jurisdiction or semantic correctness.","Fresh authored texts are new, but some underlying fault types recur. Not independent authorship or unseen semantic families.","Historical evaluation domains have already informed earlier research."]}
    (a.out/"manifest.json").write_text(json.dumps(info,indent=2))
    print("V57_DATA",json.dumps({k:v for k,v in info.items() if k!="annotation_rejected"}),flush=True)
    print("V57_ANNOTATION_REJECTED",len(rejected),flush=True)
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("--data",type=Path,required=True);p.add_argument("--out",type=Path,required=True);p.add_argument("--prior",nargs="+",type=Path,required=True);main(p.parse_args())
