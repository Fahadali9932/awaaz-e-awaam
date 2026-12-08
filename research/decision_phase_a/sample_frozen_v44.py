"""Sample the previously frozen V44 test generator without touching its train/validation families.
Run from CI with an isolated, hash-pinned copy of its two source files.
No citizen text, external data access, or model training."""
import importlib.util, json, random, sys
from pathlib import Path
from collections import Counter

source=Path(sys.argv[1])
out=Path(sys.argv[2])
spec=importlib.util.spec_from_file_location("frozen_v44_generator",source)
if spec is None or spec.loader is None:
    raise RuntimeError("cannot import frozen generator")
gen=importlib.util.module_from_spec(spec)
spec.loader.exec_module(gen)
rng=random.Random(441208)
plan=[("single",d,100) for d in gen.DEPTS]+[(b,None,600) for b in ("dual","causal","negated_resolved","review")]
seen=set(map(gen.normalized,gen.REGRESSION))
rows=[]
for bucket,dept,n in plan:
    count=0
    attempts=0
    while count<n:
        attempts+=1
        if attempts>n*100:
            raise RuntimeError("insufficient unique examples")
        rec=gen.render("test",rng,bucket,dept)
        key=gen.normalized(rec["text"])
        if key in seen or not 1<=len(rec["text"].split())<=200:
            continue
        seen.add(key);rows.append(rec);count+=1
rng.shuffle(rows)
assert len(rows)==3000
out.write_text("".join(json.dumps(r,ensure_ascii=False)+"\n" for r in rows),encoding="utf-8")
print("Frozen V44 synthetic test sample:",len(rows),dict(Counter(r["bucket"] for r in rows)),dict(Counter(r["language"] for r in rows)),flush=True)
