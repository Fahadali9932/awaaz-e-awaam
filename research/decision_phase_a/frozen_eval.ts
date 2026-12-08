import {decidePhaseA2} from "./decision_v2.ts";
import {decidePhaseA} from "./engine.ts";
import {assessComplaintDraft,type DepartmentId,type V11ModelArtifact} from "../../supabase/functions/_shared/v11-engine.ts";
import model from "../../supabase/functions/submit-classified-complaint/v11_model.json" with {type:"json"};
const artifact=model as unknown as V11ModelArtifact;
type RecordRow={text:string;expected:DepartmentId[];review:boolean;bucket:string;language:string;families:string[]};
type Outcome={state:string;departments:DepartmentId[];correct:boolean;ms:number;reason?:string;confidence?:string};
type Row={id:number;bucket:string;language:string;review:boolean;expected:DepartmentId[];baseline:Outcome;v1:Outcome;v2:Outcome};
const order=(ds:DepartmentId[])=>[...new Set(ds)].sort();
const same=(a:DepartmentId[],b:DepartmentId[])=>JSON.stringify(order(a))===JSON.stringify(order(b));
const correctness=(r:RecordRow,state:string,ds:DepartmentId[])=>r.review?(state==="review"||state==="ask"):state==="ready"&&same(r.expected,ds);
function metrics(rows:Row[],k:"baseline"|"v1"|"v2"){
 const ready=rows.filter(r=>r[k].state==="ready"),required=rows.filter(r=>r.review);
 const times=rows.map(r=>r[k].ms).sort((a,b)=>a-b);
 return {n:rows.length,correct:rows.filter(r=>r[k].correct).length,ready:ready.length,correctReady:ready.filter(r=>r[k].correct).length,wrongReady:ready.filter(r=>!r[k].correct).length,requiredDefer:required.length,correctDefer:required.filter(r=>r[k].correct).length,p50Ms:times[Math.floor(times.length*.5)]??null,p95Ms:times[Math.floor(times.length*.95)]??null};
}
function summary(rows:Row[]){return {baseline:metrics(rows,"baseline"),v1:metrics(rows,"v1"),v2:metrics(rows,"v2")};}
if(import.meta.main){
 if(Deno.args.length!==1)throw Error("expected frozen sample path");
 const raw=await Deno.readTextFile(Deno.args[0]);
 const records=raw.trim().split("\n").map(l=>JSON.parse(l) as RecordRow);
 if(records.length!==3000)throw Error("sample count");
 // Warm all policies before measuring on the same CPU and artifact.
 const warm="Sarak toot gayi hai.";
 assessComplaintDraft(warm,artifact);decidePhaseA(warm,artifact);decidePhaseA2(warm,artifact);
 const memoryBefore=Deno.memoryUsage().rss;let maxRss=memoryBefore;
 const rows:Row[]=records.map((r,id)=>{
  const b0=performance.now();const b=assessComplaintDraft(r.text,artifact);const bms=performance.now()-b0;
  const bd=b.state==="ready"?order(b.departments):[];
  const s=performance.now();const v1=decidePhaseA(r.text,artifact);const v1ms=performance.now()-s;
  const t=performance.now();const v2=decidePhaseA2(r.text,artifact);const v2ms=performance.now()-t;
  if(v2.departments.length>2||(v2.state!=="ready"&&v2.departments.length))throw Error("unsafe output "+id);
  if(id%25===0)maxRss=Math.max(maxRss,Deno.memoryUsage().rss);
  return {id,bucket:r.bucket,language:r.language,review:r.review,expected:r.expected,
    baseline:{state:b.state,departments:bd,correct:correctness(r,b.state,bd),ms:bms},
    v1:{state:v1.state,departments:v1.departments,correct:correctness(r,v1.state,v1.departments),ms:v1ms,reason:v1.reason,confidence:v1.confidence},
    v2:{state:v2.state,departments:v2.departments,correct:correctness(r,v2.state,v2.departments),ms:v2ms,reason:v2.reason,confidence:v2.confidence}};
 });
 const byBucket=Object.fromEntries([...new Set(rows.map(r=>r.bucket))].map(k=>[k,summary(rows.filter(r=>r.bucket===k))]));
 const byLanguage=Object.fromEntries([...new Set(rows.map(r=>r.language))].map(k=>[k,summary(rows.filter(r=>r.language===k))]));
 const confidence=Object.fromEntries([...new Set(rows.filter(r=>r.v2.state==="ready").map(r=>r.v2.confidence))].map(k=>{
  const a=rows.filter(r=>r.v2.state==="ready"&&r.v2.confidence===k);
  return [k??"unknown",{n:a.length,correct:a.filter(r=>r.v2.correct).length}];
 }));
 const overall=summary(rows);
 const x=overall.v2;
 const gate={proposed:true,exact95:x.correct/x.n>=.95,mandatoryReview99:x.correctDefer/x.requiredDefer>=.99,wrongReadyAtMost1Percent:x.ready>0&&x.wrongReady/x.ready<=.01,nonRegression:x.correct>=overall.baseline.correct,independentHumanLabels:false};
 console.log(JSON.stringify({scope:"pre-existing V44 test-family synthetic sample, seed 441208; not independently human-labeled or citizen traffic",n:rows.length,overall,byBucket,byLanguage,confidence,memory:{rssBefore:memoryBefore,rssAfter:Deno.memoryUsage().rss,peakObservedRss:maxRss,scope:"shared process running all three policies; not isolated candidate RSS"},gate,rows},null,2));
}
