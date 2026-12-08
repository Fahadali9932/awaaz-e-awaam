import {fit,predict,artifact,type Model} from "./atomic_learner.ts";
import {buildTraining} from "../decision_phase_b/training_graph.ts";
import {buildEvaluation} from "../decision_phase_b/behavioral_eval_graph.ts";
import {buildFresh} from "../decision_phase_b/fresh_graph.ts";
import {verifyPartitions,DEPTS,same,type Dept,type Scenario,sha256} from "../decision_phase_b/contracts.ts";
import {decideV6,parseScopes} from "./graph_engine.ts";
type R=Dept[]|"defer";
type Prepared={expected:R;base:R;safe:boolean;potential:{owner:Dept|null;score:number;other:number;uncertain:number;role:string}[]};
const train=buildTraining("train",6000,885901),cal=buildTraining("calibration",1200,91733),dev=buildEvaluation(2400,10973051),challenge=buildFresh();
const integrity=verifyPartitions([train,cal,dev,challenge]);
const m=await fit(train);
function prepare(rows:Scenario[]):Prepared[]{return rows.map(r=>{
 const d=decideV6(r.text),p=parseScopes(r.text);
 const base=d.state==="ready"?d.departments:"defer";
 const safe=d.state==="ready"||d.reason==="NO_ACTIVE_ISSUE";
 const potential=p.scopes.filter(s=>s.role==="active"||s.role==="context"&&s.owners.length===1).map(s=>{
  const scores=predict(s.text,m),owner=s.owners.length===1?s.owners[0]:null;
  return {owner,score:owner?scores.active[owner]:0,other:Math.max(...DEPTS.filter(d=>d!==owner).map(d=>scores.active[d])),uncertain:scores.uncertain,role:s.role};
 });
 return {expected:r.expected,base,safe,potential};
});}
type Policy="graph"|"veto"|"recover"|"hybrid";
function route(r:Prepared,policy:Policy,t:number,u:number):R{
 if(policy==="graph"||!r.safe)return r.base;
 const set=new Set<Dept>(r.base==="defer"?[]:r.base);
 for(const p of r.potential){
  if((policy==="veto"||policy==="hybrid")&&p.role==="active"&&p.uncertain>=u)return "defer";
  if((policy==="recover"||policy==="hybrid")&&p.role==="context"&&p.owner&&p.score>=t&&p.other<.5&&p.uncertain<.25)set.add(p.owner);
 }
 return set.size>=1&&set.size<=2?[...set].sort():"defer";
}
function metric(rows:Prepared[],policy:Policy,t:number,u:number){
 let correct=0,ready=0,wrong=0,must=0,review=0;
 for(const r of rows){const p=route(r,policy,t,u),ok=same(r.expected,p);correct+=Number(ok);ready+=Number(p!=="defer");wrong+=Number(!ok&&p!=="defer");must+=Number(r.expected==="defer");review+=Number(ok&&r.expected==="defer");}
 return{n:rows.length,correct,exact:correct/rows.length,ready,wrong,precision:ready?(ready-wrong)/ready:null,reviewRecall:must?review/must:null,coverage:ready/rows.length};
}
const prepared=prepare(cal);
const baseline=metric(prepared,"graph",1,1);
const trials:{policy:Policy;t:number;u:number;m:ReturnType<typeof metric>}[]=[];
for(const policy of ["graph","veto","recover","hybrid"] as Policy[])for(const t of [.75,.85,.9,.95,.98])for(const u of [.8,.9,.95])trials.push({policy,t,u,m:metric(prepared,policy,t,u)});
trials.sort((a,b)=>(b.m.correct-5*b.m.wrong)-(a.m.correct-5*a.m.wrong)||Number(b.policy==="graph")-Number(a.policy==="graph"));
const best=trials[0],bestLearned=trials.find(x=>x.policy!=="graph")!;
const results=Object.fromEntries(Object.entries({dev,challenge}).map(([k,rows])=>{const p=prepare(rows);return[k,{graph:metric(p,"graph",1,1),selected:metric(p,best.policy,best.t,best.u),bestLearned:metric(p,bestLearned.policy,bestLearned.t,bestLearned.u)}];}));
let n=0,correct=0,uncertain=0,uncertainCorrect=0;const language:Record<string,{n:number;correct:number}>={};
for(const r of cal)for(const u of r.units){const p=predict(u.text,m),expected=[...new Set(u.issues.filter(x=>x.role==="active").map(x=>x.dept))].sort(),active=DEPTS.filter(d=>p.active[d]>=.5).sort();const hit=JSON.stringify(expected)===JSON.stringify(active);n++;correct+=Number(hit);const g=language[r.language]??={n:0,correct:0};g.n++;g.correct+=Number(hit);if(u.issues.some(x=>x.role==="uncertain")){uncertain++;uncertainCorrect+=Number(p.uncertain>=.5);}}
const out=Deno.args[0];await Deno.mkdir(out,{recursive:true});const serialized=JSON.stringify(artifact(m));await Deno.writeTextFile(out+"/atomic-model.json",serialized);
const report={scope:"offline learned verifier, graph supervision only, no new independent real-world evidence",trainComplaints:train.length,uniqueAtomicUnits:m.n,trainHash:m.trainHash,integrity,calibration:baseline,selected:best,bestLearned,atomicCalibration:{n,correct,uncertain,uncertainCorrect,language},results,artifactBytes:new TextEncoder().encode(serialized).length,productionAuthorized:false};
await Deno.writeTextFile(out+"/report.json",JSON.stringify(report,null,2));console.log("V6_ATOMIC_REPORT "+JSON.stringify(report));
