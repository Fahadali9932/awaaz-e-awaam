import model from "../../../../../supabase/functions/submit-classified-complaint/v11_model.json" with {type:"json"};
import {assessComplaintDraft,type V11ModelArtifact,type UnderstandingResult} from "../../../../../supabase/functions/_shared/v11-engine.ts";
import {guardedDecision} from "./controlled_guard.ts";
const root="runtime-verification";
const fixtures=JSON.parse(await Deno.readTextFile(root+"/fixtures.json"));
const raw=JSON.parse(await Deno.readTextFile(root+"/light-predictions.json"));
const lookup=new Map(raw.map((p:any)=>[p.id,p]));
const same=(a:string[],b:string[])=>a.length===b.length&&a.every(x=>b.includes(x));
const ready=(x:UnderstandingResult)=>x.state==="ready"&&!x.prediction.needsReview;
let invariantFailures=0;
const rows=fixtures.map((f:any)=>{
 const old=assessComplaintDraft(f.text,model as unknown as V11ModelArtifact);
 const c=lookup.get(f.id) as any;
 if(!c||c.decisionParity!==true||!c.tokenParity)throw Error("missing verified candidate "+f.id);
 const guarded=guardedDecision(old,c);
 if(old.state!=="ready"&&guarded!==old)invariantFailures++;
 if(ready(guarded)&&(!ready(old)||guarded!==old))invariantFailures++;
 if(guarded.state==="ready"&&(guarded.departments.length<1||guarded.departments.length>2))invariantFailures++;
 if(old.state==="ready"){
  for(const bad of [null,{predicted:[],review:false},{predicted:["unknown"],review:false},{predicted:old.departments,review:true},{predicted:["kmc","kwsc","ssgc"],review:false}]){
   if(guardedDecision(old,bad).state==="ready")invariantFailures++;
  }
 }
 const score=(x:UnderstandingResult)=>({auto:ready(x),correct:f.needs_review?!ready(x):x.state==="ready"&&!x.prediction.needsReview&&same(x.departments,f.expected),unsafe:f.needs_review&&ready(x)});
 return {id:f.id,group:f.group,expected:f.expected,needs_review:f.needs_review,legacy:score(old),guarded:score(guarded),candidate:{auto:!c.review,correct:f.needs_review?c.review:!c.review&&same(c.predicted,f.expected),unsafe:f.needs_review&&!c.review}};
});
const summarize=(a:typeof rows)=>Object.fromEntries(["legacy","candidate","guarded"].map(k=>{const z=a.map(r=>r[k as "legacy"|"candidate"|"guarded"]);return [k,{n:z.length,correct:z.filter(x=>x.correct).length,auto:z.filter(x=>x.auto).length,unsafe:z.filter(x=>x.unsafe).length}];}));
const metrics=summarize(rows),groups=Object.fromEntries([...new Set(rows.map(r=>r.group))].map(k=>[k,summarize(rows.filter(r=>r.group===k))]));
const gate=JSON.parse(await Deno.readTextFile(root+"/light-report.json"));
const blockers=[];
if(!gate.performanceEligible)blockers.push("runtime performance");
if(invariantFailures)blockers.push("routing invariants");
if(metrics.guarded.unsafe)blockers.push("guarded mandatory-review safety");
if(metrics.guarded.correct<metrics.legacy.correct)blockers.push("guarded correct routing regression versus actual V11");
const report={metrics,groups,invariantFailures,blockers,controlled_routing_eligible:blockers.length===0,production_activation:false,limitations:"Conservative agreement-only cannot add new automatic assignments, and does not certify actual hosted runtime. No deploy. Test cases are synthetic."};
await Deno.writeTextFile(root+"/controlled-report.json",JSON.stringify(report,null,2));
await Deno.writeTextFile(root+"/controlled-predictions.json",JSON.stringify(rows));
console.log("CONTROLLED_RESULT "+JSON.stringify(report));
