import {decideGraph,parseScopes} from "./graph_engine.ts";
import {normalizeV5} from "./concepts.ts";
import {buildEvaluation} from "../decision_phase_b/behavioral_eval_graph.ts";
import {buildFresh} from "../decision_phase_b/fresh_graph.ts";
import {buildTraining} from "../decision_phase_b/training_graph.ts";
import {sha256,same,type Scenario,type Dept} from "../decision_phase_b/contracts.ts";
import {decideV4} from "../decision_phase_a/decision_v4.ts";
import {train as trainPrototypes,type Catalog} from "../decision_phase_a/prototypes.ts";
import {assessComplaintDraft,type V11ModelArtifact} from "../../supabase/functions/_shared/v11-engine.ts";
import rawModel from "../../supabase/functions/submit-classified-complaint/v11_model.json" with {type:"json"};
const artifact=rawModel as unknown as V11ModelArtifact;
type Outcome={state:string;departments:Dept[];reason?:string;ms:number};
type Key="v11"|"v4"|"v5";
type Row={id:string;bucket:string;language:string;expected:Dept[]|"defer";v11:Outcome;v4:Outcome;v5:Outcome;pair?:Scenario["pair"]};
const keys:Key[]=["v11","v4","v5"];
const correct=(r:Row,k:Key)=>r.expected==="defer"?["review","ask"].includes(r[k].state):r[k].state==="ready"&&same(r.expected,r[k].departments);
const timed=<T,>(f:()=>T)=>{const t=performance.now(),r=f();return {...r,ms:performance.now()-t};};
const metric=(rs:Row[],k:Key)=>{
 const ready=rs.filter(r=>r[k].state==="ready"),must=rs.filter(r=>r.expected==="defer"),correctReady=ready.filter(r=>correct(r,k)).length,correctDefer=must.filter(r=>correct(r,k)).length;
 const times=rs.map(r=>r[k].ms).sort((a,b)=>a-b);
 return {n:rs.length,correct:correctReady+correctDefer,exact:rs.length?(correctReady+correctDefer)/rs.length:null,ready:ready.length,correctReady,wrongReady:ready.length-correctReady,precision:ready.length?correctReady/ready.length:null,coverage:rs.length?ready.length/rs.length:null,requiredReview:must.length,correctReview:correctDefer,reviewRecall:must.length?correctDefer/must.length:null,p50Ms:times[Math.floor(times.length*.5)]??null,p95Ms:times[Math.floor(times.length*.95)]??null};
};
if(import.meta.main){
 const [catalogPath,dir]=Deno.args;
 const proto=trainPrototypes(JSON.parse(await Deno.readTextFile(catalogPath)) as Catalog);
 const datasets={development:buildEvaluation(2400,10973051),challenge:buildFresh(),calibration:buildTraining("calibration",600,91733)};
 const summary:Record<string,unknown>={};
 const errorStrata=new Set<string>();
 const rssBefore=Deno.memoryUsage().rss;
 for(const [name,data] of Object.entries(datasets)){
  const rows:Row[]=data.map(s=>{
   const v11=timed(()=>{const r=assessComplaintDraft(s.text,artifact);return {state:r.state,departments:r.state==="ready"?[...new Set(r.departments)].sort():[]};});
   const v4=timed(()=>decideV4(s.text,artifact,proto,{score:.12,margin:.02}));
   const v5=timed(()=>decideGraph(s.text));
   if(v5.departments.length>2||v5.state!=="ready"&&v5.departments.length)throw Error("route invariant");
   return {id:s.id,bucket:s.bucket,language:s.language,expected:s.expected,v11,v4,v5,pair:s.pair};
  });
  const summarize=(rs:Row[])=>Object.fromEntries(keys.map(k=>[k,metric(rs,k)]));
  summary[name]={hash:await sha256(JSON.stringify(data)),summary:summarize(rows),byBucket:Object.fromEntries([...new Set(rows.map(r=>r.bucket))].map(b=>[b,summarize(rows.filter(r=>r.bucket===b))])),byLanguage:Object.fromEntries([...new Set(rows.map(r=>r.language))].map(l=>[l,summarize(rows.filter(r=>r.language===l))]))};
  // Only synthetic development errors. Never log raw production data.
  {
   const byId=new Map(data.map(s=>[s.id,s]));
   for(const r of rows.filter(r=>!correct(r,"v5"))){
    const key=name+":"+r.bucket+":"+r.language+":"+r.expected+":"+r.v5.departments+":"+r.v5.reason;
    if(errorStrata.has(key)||[...errorStrata].filter(k=>k.startsWith(name+":")).length>=(name==="challenge"?60:name==="calibration"?45:35))continue;errorStrata.add(key);
    const text=byId.get(r.id)!.text;
    console.log("V5_GRAPH_ERROR "+JSON.stringify({split:name,id:r.id,bucket:r.bucket,language:r.language,expected:r.expected,actual:r.v5.departments,reason:r.v5.reason,text,normal:normalizeV5(text),scopes:parseScopes(text).scopes}));
   }
  }
 }
 const report={scope:"previously inspected Phase B synthetic regressions and calibration; not unseen holdout; graph-only candidate",summary,rssBefore,rssAfter:Deno.memoryUsage().rss,productionAuthorized:false};
 await Deno.mkdir(dir,{recursive:true});await Deno.writeTextFile(dir+"/graph-report.json",JSON.stringify(report,null,2));
 console.log("V5_GRAPH_REPORT "+JSON.stringify(report));
}
