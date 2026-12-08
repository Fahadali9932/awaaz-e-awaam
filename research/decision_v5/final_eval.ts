/** Acceptance-only runner. Candidate code is frozen before scoring.
 * The separately authored challenge is materialized from its pinned commit
 * by the workflow. No fitting against final challenge labels.
 */
import {buildFinalChallenge} from "./final_challenge.ts";
import {decideGraph} from "./graph_engine.ts";
import {buildTraining} from "../decision_phase_b/training_graph.ts";
import {buildEvaluation} from "../decision_phase_b/behavioral_eval_graph.ts";
import {buildFresh} from "../decision_phase_b/fresh_graph.ts";
import {verifyPartitions,sha256,same,type Dept,type Scenario} from "../decision_phase_b/contracts.ts";
import {decideV4} from "../decision_phase_a/decision_v4.ts";
import {train as trainPrototypes,type Catalog} from "../decision_phase_a/prototypes.ts";
import {train as trainPhaseB} from "../decision_phase_b/learner.ts";
import {compress,decompress} from "../decision_phase_b/compact.ts";
import {decideScoped} from "../decision_phase_b/scoped_policy.ts";
import {assessComplaintDraft,type V11ModelArtifact} from "../../supabase/functions/_shared/v11-engine.ts";
import rawModel from "../../supabase/functions/submit-classified-complaint/v11_model.json" with {type:"json"};
const artifact=rawModel as unknown as V11ModelArtifact;
type Key="v11"|"v4"|"phaseB"|"v5";
type Outcome={state:string;departments:Dept[];ms:number};
type Row={id:string;language:string;bucket:string;expected:Dept[]|"defer";pair?:Scenario["pair"];v11:Outcome;v4:Outcome;phaseB:Outcome;v5:Outcome};
const keys:Key[]=["v11","v4","phaseB","v5"];
const route=(o:Outcome)=>o.state==="ready"?o.departments:"defer";
const correct=(r:Row,k:Key)=>r.expected==="defer"?["review","ask"].includes(r[k].state):r[k].state==="ready"&&same(r.expected,r[k].departments);
const timed=<T,>(f:()=>T)=>{const t=performance.now(),r=f();return {...r,ms:performance.now()-t};};
function metric(rs:Row[],k:Key){
 const ready=rs.filter(r=>r[k].state==="ready"),must=rs.filter(r=>r.expected==="defer"),correctReady=ready.filter(r=>correct(r,k)).length,correctDefer=must.filter(r=>correct(r,k)).length;
 const times=rs.map(r=>r[k].ms).sort((a,b)=>a-b);
 return {n:rs.length,correct:correctReady+correctDefer,exact:rs.length?(correctReady+correctDefer)/rs.length:null,ready:ready.length,wrongReady:ready.length-correctReady,correctReady,precision:ready.length?correctReady/ready.length:null,coverage:rs.length?ready.length/rs.length:null,requiredReview:must.length,correctReview:correctDefer,reviewRecall:must.length?correctDefer/must.length:null,p50Ms:times[Math.floor(times.length*.5)]??null,p95Ms:times[Math.floor(times.length*.95)]??null};
}
const summarize=(rs:Row[])=>Object.fromEntries(keys.map(k=>[k,metric(rs,k)]));
const [catalogPath,dir]=Deno.args;
const train=buildTraining("train",10000,172121),cal=buildTraining("calibration",1200,731121),dev=buildEvaluation(2400,10973051),challenge=buildFresh(),final=buildFinalChallenge();
const hash=await sha256(JSON.stringify(final));
if(hash!=="2b35306ad3a8ed2e60ba6eeb83ae16526ada5bd302955d9873503520d3eda1f5"||final.length!==900)throw Error("frozen oracle mismatch");
const integrity=verifyPartitions([train,cal,dev,challenge,final]);
const proto=trainPrototypes(JSON.parse(await Deno.readTextFile(catalogPath)) as Catalog);
// Reproduce Phase B's frozen model without seeing final labels.
const phaseB=await decompress(await compress(await trainPhaseB(train)));
const rows:Row[]=final.map(s=>{
 const v11=timed(()=>{const x=assessComplaintDraft(s.text,artifact);return {state:x.state,departments:x.state==="ready"?[...new Set(x.departments)].sort():[]};});
 const v4=timed(()=>decideV4(s.text,artifact,proto,{score:.12,margin:.02}));
 const b=timed(()=>decideScoped(s.text,artifact,proto,phaseB,{active:.35,uncertainty:.45}));
 const v5=timed(()=>decideGraph(s.text));
 if(v5.departments.length>2||v5.state!=="ready"&&v5.departments.length)throw Error("route invariant");
 return {id:s.id,language:s.language,bucket:s.bucket,expected:s.expected,pair:s.pair,v11,v4,phaseB:b,v5};
});
const base=rows.filter(r=>!r.pair),byId=new Map(rows.map(r=>[r.id,r]));
const behavior=Object.fromEntries(keys.map(k=>{
 const pairs=rows.filter(r=>r.pair);
 const group=(relation:"invariant"|"changed")=>{
  const xs=pairs.filter(r=>r.pair!.relation===relation);
  return {n:xs.length,consistent:xs.filter(r=>(same(route(r[k]),route(byId.get(r.pair!.baseId)![k]))===(relation==="invariant"))).length,bothCorrect:xs.filter(r=>correct(r,k)&&correct(byId.get(r.pair!.baseId)!,k)).length};
 };
 return [k,{invariant:group("invariant"),changed:group("changed")}];
}));
const m=metric(rows,"v5"),mb=metric(base,"v5");
const gates={exact95:(m.exact??0)>=.95,precision99:(m.precision??0)>=.99,review99:(m.reviewRecall??0)>=.99,coverage50:(m.coverage??0)>=.5,baseExact95:(mb.exact??0)>=.95,basePrecision99:(mb.precision??0)>=.99,baseReview99:(mb.reviewRecall??0)>=.99,baseCoverage50:(mb.coverage??0)>=.5,nonRegression:(m.exact??0)>=(metric(rows,"phaseB").exact??0),independentRealWorldEvidence:false};
const report={scope:"first scoring of precommitted 900-case same-author synthetic graph challenge; 300 base scenarios and 600 paired variants; not an independent human corpus",candidateCommit:"bdbb270816fd00126dff015ee8dbe308605327b9",oracleCommit:"49c6766a141e73746d152b55264e85e135c9e38e",hash,integrity,summary:summarize(rows),base:summarize(base),byBucket:Object.fromEntries([...new Set(rows.map(r=>r.bucket))].map(b=>[b,summarize(rows.filter(r=>r.bucket===b))])),byLanguage:Object.fromEntries([...new Set(rows.map(r=>r.language))].map(l=>[l,summarize(rows.filter(r=>r.language===l))])),behavior,gates,productionAuthorized:false};
await Deno.mkdir(dir,{recursive:true});
await Deno.writeTextFile(dir+"/final-report.json",JSON.stringify(report,null,2));
await Deno.writeTextFile(dir+"/final-decisions.json",JSON.stringify(rows));
console.log("V5_FINAL_REPORT "+JSON.stringify(report));
