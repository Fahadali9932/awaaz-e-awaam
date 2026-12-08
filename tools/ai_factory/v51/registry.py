"""Durable offline SQLite feedback registry. No automatic production writes."""
import sqlite3,json,hashlib
from dataclasses import asdict
from contracts import Case,Decision,Graph,Partition,Source,digest
from diagnose import diagnose,plan_categories
class Registry:
    def __init__(self,path):
        self.db=sqlite3.connect(str(path));self.db.execute("PRAGMA foreign_keys=ON");self.db.execute("PRAGMA journal_mode=WAL")
        self.db.executescript("""
        CREATE TABLE IF NOT EXISTS cases(id TEXT PRIMARY KEY,text_hash TEXT UNIQUE NOT NULL,label_hash TEXT NOT NULL,source TEXT NOT NULL,partition TEXT NOT NULL,family TEXT,text TEXT NOT NULL,expected TEXT NOT NULL,gold_graph TEXT);
        CREATE TABLE IF NOT EXISTS observations(id INTEGER PRIMARY KEY,case_id TEXT NOT NULL REFERENCES cases(id),version TEXT NOT NULL,prediction TEXT NOT NULL,trace TEXT,correct INTEGER NOT NULL,UNIQUE(case_id,version));
        CREATE TABLE IF NOT EXISTS errors(observation_id INTEGER NOT NULL REFERENCES observations(id),ordinal INTEGER NOT NULL,component TEXT NOT NULL,code TEXT NOT NULL,attribution TEXT NOT NULL,payload TEXT NOT NULL,PRIMARY KEY(observation_id,ordinal));
        CREATE TABLE IF NOT EXISTS plans(id TEXT PRIMARY KEY,version TEXT NOT NULL,payload TEXT NOT NULL,status TEXT NOT NULL CHECK(status IN ('planned','validated','consumed','rejected')));
        CREATE TABLE IF NOT EXISTS versions(id TEXT PRIMARY KEY,parent TEXT,artifact_hash TEXT NOT NULL,status TEXT NOT NULL CHECK(status IN ('frozen','candidate','accepted_offline','rejected')),report TEXT);
        """)
    def close(self):self.db.close()
    def put(self,case:Case):
        if case.partition==Partition.LOCKED_TEST:raise ValueError("locked test cases cannot enter learning registry")
        old=self.db.execute("SELECT id,label_hash,partition FROM cases WHERE text_hash=?",(case.text_hash,)).fetchone()
        if old:
            if old!=(case.id,case.label_hash,case.partition.value):raise ValueError("duplicate text, conflicting label or partition")
            return
        with self.db:
            self.db.execute("INSERT INTO cases VALUES(?,?,?,?,?,?,?,?,?)",(case.id,case.text_hash,case.label_hash,case.source.value,case.partition.value,case.scenario_family,case.text,json.dumps(asdict(case.expected)),json.dumps(case.graph.record()) if case.graph else None))
    def record(self,case:Case,version:str,prediction:Decision,trace:Graph|None=None):
        if trace and trace.model_version!=version:raise ValueError("trace/version mismatch")
        self.put(case)
        errors=diagnose(case,prediction,trace);correct=case.expected.review==prediction.review and (case.expected.review or set(case.expected.departments)==set(prediction.departments))
        p=json.dumps(asdict(prediction),sort_keys=True);t=json.dumps(trace.record(),sort_keys=True) if trace else None
        with self.db:
            old=self.db.execute("SELECT id,prediction,trace FROM observations WHERE case_id=? AND version=?",(case.id,version)).fetchone()
            if old:
                if old[1:]!=(p,t):raise ValueError("immutable observation conflict")
                return old[0]
            oid=self.db.execute("INSERT INTO observations(case_id,version,prediction,trace,correct) VALUES(?,?,?,?,?)",(case.id,version,p,t,int(correct))).lastrowid
            self.db.executemany("INSERT INTO errors VALUES(?,?,?,?,?,?)",[(oid,i,e.component,e.code,e.attribution,json.dumps(e.record(),sort_keys=True)) for i,e in enumerate(errors)])
        return oid
    def summary(self,version):
        total,correct=self.db.execute("SELECT count(*),coalesce(sum(correct),0) FROM observations WHERE version=?",(version,)).fetchone()
        errors=[dict(component=c,code=k,attribution=a,count=n) for c,k,a,n in self.db.execute("SELECT e.component,e.code,e.attribution,count(*) FROM errors e JOIN observations o ON e.observation_id=o.id WHERE o.version=? GROUP BY e.component,e.code,e.attribution ORDER BY count(*) DESC,e.component,e.code",(version,))]
        return {"total":total,"correct":correct,"incorrect":total-correct,"errors":errors}
    def create_plan(self,version,budget,minimum_general=.25):
        if budget<1 or not .20<=minimum_general<=1:raise ValueError("invalid budget or general reserve")
        import math
        summary=self.summary(version)
        counts={}
        for row in summary["errors"]:
            if row["attribution"]=="annotation_trace_comparison":counts[row["component"]]=counts.get(row["component"],0)+row["count"]
        general=math.ceil(budget*minimum_general)
        remaining=budget-general
        # Do not manufacture component truth from final-label-only failures.
        if counts:
            total=sum(counts.values());alloc={k:remaining*v//total for k,v in counts.items()}
            for k in sorted(counts,key=lambda x:(-(remaining*counts[x]%total),x))[:remaining-sum(alloc.values())]:alloc[k]+=1
        else:alloc={"requires_component_annotation":remaining}
        plan={"version":version,"budget":budget,"balanced_general":general,"targeted":alloc,"label_requirement":"verified annotations; synthetic labels retain provenance","fresh_only":True,"exclude_partitions":["diagnostic","calibration","locked_test"],"status":"planned"}
        pid=digest(plan)
        with self.db:self.db.execute("INSERT OR IGNORE INTO plans VALUES(?,?,?,?)",(pid,version,json.dumps(plan,sort_keys=True),"planned"))
        return pid,plan
    def validate_correction(self,case,excluded_hashes,excluded_families,allow_synthetic=False):
        if case.partition!=Partition.TRAIN:raise ValueError("only training partition may be corrective material")
        if case.source!=Source.HUMAN_VERIFIED and not(allow_synthetic and case.source==Source.SYNTHETIC_ANNOTATED):raise ValueError("unverified correction")
        if not case.graph:raise ValueError("component supervision requires issue graph")
        if any(i.state.value=="active" and (not i.entity or not i.fault) for i in case.graph.issues):raise ValueError("active issue requires entity/fault annotations")
        if case.text_hash in excluded_hashes or self.db.execute("SELECT 1 FROM cases WHERE text_hash=?",(case.text_hash,)).fetchone():raise ValueError("reused complaint")
        if not case.scenario_family or case.scenario_family in excluded_families:raise ValueError("missing or held-out scenario family")
        return True
    def register_version(self,id,parent,artifact_hash,status="candidate"):
        if status not in ("frozen","candidate") or not artifact_hash:raise ValueError("invalid initial version")
        if parent and not self.db.execute("SELECT 1 FROM versions WHERE id=?",(parent,)).fetchone():raise ValueError("unknown parent")
        with self.db:self.db.execute("INSERT INTO versions VALUES(?,?,?,?,NULL)",(id,parent,artifact_hash,status))
    def decide_version(self,id,report):
        status="accepted_offline" if report["passed"] else "rejected"
        with self.db:
            cursor=self.db.execute("UPDATE versions SET status=?,report=? WHERE id=? AND status='candidate'",(status,json.dumps(report,sort_keys=True),id))
            if cursor.rowcount!=1:raise ValueError("only pending candidates may be decided")
        return status
