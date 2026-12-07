"""Phase A orchestration: validate fresh supervision, freeze manifest, gate candidate.
No training callback is invoked in Phase A."""
from contracts import digest
from guardian import compare
class Controller:
    def __init__(self,registry):self.registry=registry
    def prepare(self,plan_id,cases,excluded_hashes,excluded_families,allow_synthetic=False):
        import json
        row=self.registry.db.execute("SELECT payload,status FROM plans WHERE id=?",(plan_id,)).fetchone()
        if not row or row[1]!="planned":raise ValueError("plan unavailable")
        plan=json.loads(row[0]);cases=list(cases)
        if len(cases)!=plan["budget"]:raise ValueError("wrong correction budget")
        hashes=set(excluded_hashes);ids=set();families=set(excluded_families)
        for c in cases:
            self.registry.validate_correction(c,hashes,families,allow_synthetic)
            if c.id in ids:raise ValueError("duplicate case id")
            ids.add(c.id);hashes.add(c.text_hash)
        manifest={"plan_id":plan_id,"cases":[{"id":c.id,"text_hash":c.text_hash,"label_hash":c.label_hash,"source":c.source.value,"family":c.scenario_family} for c in cases],"training_authorized":False}
        manifest["sha256"]=digest(manifest)
        # Atomic plan transition and persistence; explicit later training authorization required.
        with self.registry.db:
            self.registry.db.execute("UPDATE plans SET status='validated' WHERE id=? AND status='planned'",(plan_id,))
        return manifest
    def assess(self,version,baseline,candidate,absolute=True):
        result=compare(baseline,candidate,absolute)
        status=self.registry.decide_version(version,result)
        return {**result,"version":version,"status":status}
