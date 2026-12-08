/** Score the frozen candidate against new authored scenario graphs. No fitting. */
import {buildFresh} from "./fresh_graph.ts";
import {buildTraining} from "./training_graph.ts";
import {buildEvaluation} from "./behavioral_eval_graph.ts";
import {verifyPartitions,same,sha256,type Dept,type Scenario} from "./contracts.ts";
import {decompress,type Compact} from "./compact.ts";
import {version} from "./learner.ts";
import {decideScoped} from "./scoped_policy.ts";
import {decide,type Thresholds} from "./policy.ts";
import {decideV4} from "../decision_phase_a/decision_v4.ts";
import {train as trainPrototypes,type Catalog} from "../decision_phase_a/prototypes.ts";
import {assessComplaintDraft,type V11ModelArtifact} from "../../supabase/functions/_shared/v11-engine.ts";
import rawModel from "../../supabase/functions/submit-classified-complaint/v11_model.json" with {type:"json"};
const artifact=rawModel as unknown as V11ModelArtifact;
type O={state:string;departments:Dept[];ms:number};
type Key="v11"|"v4"|"strict"|"candidate";
type Row={id:string;bucket:string;language:string;expected:Dept[]|"defer";pair?:Scenario["pair"];v11:O;v4:O;strict:O;candidate:O};
const keys:Key[]=["v11","v4","strict","candidate"];
const route=(o:O)=>o.state==="ready"?o.departments:"defer";
const correct=(r:Row,k:Key)=>r.expected==="defer"?["review","ask"].includes(r[k].state):r[k].state==="ready"&&same(r.expected,r[k].departments);
const timed=<T,>(f:()=>T)=>{const t=performance.now(),r=f();return {...r,ms:performance.now()-t};};
function metric(rs:Row[],k:Key){
 const ready=rs.filter(r=>r[k].state==="ready"),must=rs.filter(r=>r.expected==="defer"),correctReady=ready.filter(r=>correct(r,k)).length,correctDefer=must.filter(r=>correct(r,k)).length;
 const byId=new Map(rs.map(r=>[r.id,r]));
 const pairs=rs.filter(r=>r.pair&&byId.has(r.pair.baseId));
 const durations=rs.map(r=>r[k].ms).sort((a,b)=>a-b);
 return {n:rs.length,correct:correctReady+correctDefer,exact:rs.length?(correctReady+correctDefer)/rs.length:null,ready:ready.length,correctReady,wrongReady:ready.length-correctReady,precision:ready.length?correctReady/ready.length:null,coverage:rs.length?ready.length/rs.length:null,requiredDefer:must.length,correctDefer,reviewRecall:must.length?correctDefer/must.length:null,pairs:pairs.length,invariantPass:pairs.filter(r=>same(route(r[k]),route(byId.get(r.pair!.baseId)![k]))).length,pairsBothCorrect:pairs.filter(r=>correct(r,k)&&correct(byId.get(r.pair!.baseId)!,k)).length,p50Ms:durations[Math.floor(durations.length*.5)]??null,p95Ms:durations[Math.floor(durations.length*.95)]??null};
}
if(import.meta.main){
 const [catalogPath,dir]=Deno.args;
 const prev=JSON.parse(await Deno.readTextFile(dir+"/report.json"));
 const t=prev.threshold as Thresholds;
 const m=await decompress(JSON.parse(await Deno.readTextFile(dir+"/compact-model.json")) as Compact);
 if((await version(m,null)).id!==prev.model.id)throw Error("candidate differs from evaluated model");
 const proto=trainPrototypes(JSON.parse(await Deno.readTextFile(catalogPath)) as Catalog);
 const train=buildTraining("train",10000,172121),cal=buildTraining("calibration",1200,731121),inspected=buildEvaluation(2400,10973051),fresh=buildFresh();
 const integrity=verifyPartitions([train,cal,inspected,fresh]);
 if(await sha256(JSON.stringify(train))!==prev.hashes.train||await sha256(JSON.stringify(cal))!==prev.hashes.calibration||await sha256(JSON.stringify(inspected))!==prev.hashes.evaluation)throw Error("previous datasets changed");
 const rows:Row[]=fresh.map(s=>{
  const v11=timed(()=>{const x=assessComplaintDraft(s.text,artifact);return {state:x.state,departments:x.state==="ready"?[...new Set(x.departments)].sort():[]};});
  const v4=timed(()=>decideV4(s.text,artifact,proto,{score:.12,margin:.02}));
  const strict=timed(()=>decide(s.text,artifact,proto,m,t));
  const candidate=timed(()=>decideScoped(s.text,artifact,proto,m,t));
  if(candidate.departments.length>2||candidate.state!=="ready"&&candidate.departments.length)throw Error("route invariant");
  return {id:s.id,bucket:s.bucket,language:s.language,expected:s.expected,pair:s.pair,v11,v4,strict,candidate};
 });
 const summarize=(r:Row[])=>Object.fromEntries(keys.map(k=>[k,metric(r,k)]));
 const summary=summarize(rows);
 const report={scope:"Post-candidate same-author synthetic natural-language challenge; 48 scenario texts plus paired harmless framing variants; not a human gold corpus",frozenCandidateSource:"e99f9300a3bdd90df9b5ee16513ee64cd1f62295",candidateId:prev.model.id,threshold:t,integrity,hash:await sha256(JSON.stringify(fresh)),summary,byBucket:Object.fromEntries([...new Set(rows.map(r=>r.bucket))].map(b=>[b,summarize(rows.filter(r=>r.bucket===b))])),byLanguage:Object.fromEntries([...new Set(rows.map(r=>r.language))].map(l=>[l,summarize(rows.filter(r=>r.language===l))])),productionAuthorized:false};
 await Deno.writeTextFile(dir+"/fresh-report.json",JSON.stringify(report,null,2));
 console.log(JSON.stringify(report,null,2));
}
