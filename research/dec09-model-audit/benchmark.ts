import cases from "./fixtures.json" with {type:"json"};
import * as legacy from "./live/functions/_shared/v11-engine.ts";
import art from "./live/functions/submit-classified-complaint/v11_model.json" with {type:"json"};
import {decideV6} from "./live/functions/submit-classified-complaint/v6_bundle/decision_v6/graph_engine.ts";
import {v6Gate} from "./live/functions/submit-classified-complaint/v6_bundle/gate.ts";
import {applyV30_1RoutingGuard} from "./live/functions/_shared/v30_1-routing-guard.ts";
import * as old from "../../supabase/functions/_shared/v11-engine.ts";
import {decideGraph} from "./v5/graph_engine.ts";
import {initialize,classify} from "./live/functions/submit-classified-complaint/final20k-runtime.ts";
type Decision={labels:string[],review:boolean,reason?:string};
const methods:Record<string,(t:string)=>Decision>={};
const errors:Record<string,string>={};
const decide=(text:string,e:any,a:any):Decision=>{const d=e.assessComplaintDraft(text,a);return {labels:d.state==="ready"?d.departments:[],review:d.state!=="ready"||d.departments.length>2,reason:d.reason??d.prediction?.reviewReason??d.state}};
methods["deployed V11"]=t=>decide(t,legacy,art);
methods["deployed V6"]=t=>{const d=decideV6(t);return {labels:d.departments,review:d.state!=="ready",reason:d.reason}};
methods["live combined"]=t=>{const d=decide(t,legacy,art),g=applyV30_1RoutingGuard(t,d.labels as any,undefined),ds=g.hold?[]:d.labels,v=v6Gate(t,ds,d.review||g.hold);return {labels:ds,review:v.status!=="agree",reason:v.status}};
methods["V5"]=t=>{const d=decideGraph(t);return {labels:d.departments,review:d.state!=="ready",reason:d.reason}};
methods["repository V11/live weights"]=t=>decide(t,old,art);
for(const [name,p] of [["Run004","../../data/v11/curriculum_runs/run_004/candidate_model.json"],["Run006","../../data/v11/curriculum_runs/run_006/candidate_model.json"],["Registry candidate","../../tools/ai_factory/registry/candidate_model.json"]]){try{const a=JSON.parse(await Deno.readTextFile(new URL(p,import.meta.url)));methods[name]=t=>decide(t,old,a)}catch(e){errors[name]=String(e)}}
for(const v of ["2","4","5","6"]){try{const e=await import("../../src/services/v13_"+v+"/v13_"+v+"_engine.ts");methods["V13."+v]=t=>{const d=e["assessComplaintDraftV13_"+v](t,art);return {labels:d.state==="ready"?d.departments:[],review:d.state!=="ready"||d.departments.length>2,reason:d.reason??d.state}}}catch(e){errors["V13."+v]=String(e)}}
try{const m=await import("../../src/services/multiLabelClassifier.ts");methods["V10"]=t=>{const d=m.classifyMultiLabel(t,{hasLocation:true});return {labels:d.departments,review:d.needsReview||d.departments.length>2,reason:d.reviewReason}}}catch(e){errors.V10=String(e)}
try{await initialize();methods["Final20K"]=t=>{const d=classify(t);return {labels:d.predicted,review:d.review,reason:"neural"}}}catch(e){errors.Final20K=String(e)}
const results:Record<string,unknown>={};
for(const [name,fn] of Object.entries(methods)){const records=cases.map((c,i)=>{const start=performance.now();try{const d=fn(c.text),labels=d.review?[]:[...new Set(d.labels)].sort();return {i,bucket:c.bucket,expected:c.expected,actual:labels,review:d.review,correct:JSON.stringify(labels)===JSON.stringify(c.expected),elapsedMs:performance.now()-start,reason:d.reason}}catch(e){return {i,bucket:c.bucket,expected:c.expected,actual:[],review:true,correct:false,elapsedMs:performance.now()-start,error:String(e)}}});const stats=(rr:typeof records)=>({n:rr.length,correct:rr.filter(x=>x.correct).length,routed:rr.filter(x=>x.actual.length).length,wrong:rr.filter(x=>x.actual.length&&!x.correct).length,errors:rr.filter(x=>"error" in x).length,p95ms:rr.map(x=>x.elapsedMs).sort((a,b)=>a-b)[Math.ceil(rr.length*.95)-1]});const buckets=Object.fromEntries([...new Set(cases.map(c=>c.bucket))].map(b=>[b,stats(records.filter(x=>x.bucket===b))]));results[name]={overall:stats(records),buckets,records};console.log("BENCH "+JSON.stringify({name,overall:stats(records),buckets}));}
console.log("LOAD_ERRORS "+JSON.stringify(errors));
await Deno.writeTextFile("model-audit-results.json",JSON.stringify({cases,results,errors},null,2));
