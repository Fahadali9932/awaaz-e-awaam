import {decideV6 as chainCandidate} from "./live/functions/submit-classified-complaint/v6_bundle/decision_v6/graph_engine_chain.ts";
import {decideV6 as repaired,normalizeV6 as normalizeRepaired} from "./live/functions/submit-classified-complaint/v6_bundle/decision_v6/graph_engine_repair.ts";
import {normalizeV6} from "./live/functions/submit-classified-complaint/v6_bundle/decision_v6/concepts.ts";
import * as legacy from "./live/functions/_shared/v11-engine.ts";
import art from "./live/functions/submit-classified-complaint/v11_model.json" with {type:"json"};
import {decideV6,parseScopes,ownership} from "./live/functions/submit-classified-complaint/v6_bundle/decision_v6/graph_engine.ts";
import {v6Gate} from "./live/functions/submit-classified-complaint/v6_bundle/gate.ts";
import {applyV30_1RoutingGuard} from "./live/functions/_shared/v30_1-routing-guard.ts";
type Decision={labels:string[],review:boolean,reason?:string};
const methods:Record<string,(t:string)=>Decision>={};
const errors:Record<string,string>={};
const decide=(text:string,e:any,a:any):Decision=>{const d=e.assessComplaintDraft(text,a);return {labels:d.state==="ready"?d.departments:[],review:d.state!=="ready"||d.departments.length>2,reason:d.reason??d.prediction?.reviewReason??d.state}};
methods["deployed V11"]=t=>decide(t,legacy,art);
methods["deployed V6"]=t=>{const d=decideV6(t);return {labels:d.departments,review:d.state!=="ready",reason:d.reason}};
methods["live combined"]=t=>{const d=decide(t,legacy,art),g=applyV30_1RoutingGuard(t,d.labels as any,undefined),ds=g.hold?[]:d.labels,v=v6Gate(t,ds,d.review||g.hold);return {labels:ds,review:v.status!=="agree",reason:v.status}};
methods["V11 + guard only"]=t=>{const d=decide(t,legacy,art),g=applyV30_1RoutingGuard(t,d.labels as any,undefined);return {...d,review:d.review||g.hold,reason:g.reason??d.reason}};
methods["V6 + guard only"]=t=>{const d=decideV6(t),g=applyV30_1RoutingGuard(t,d.departments,undefined);return {labels:d.departments,review:d.state!=="ready"||g.hold,reason:g.reason??d.reason}};
methods["agreement without guard"]=t=>{const d=decide(t,legacy,art),v=v6Gate(t,d.labels,d.review);return {labels:d.labels,review:v.status!=="agree",reason:v.status}};
methods["V6 normalization + causal repair"]=t=>{const d=repaired(t);return {labels:d.departments,review:d.state!=="ready",reason:d.reason}};
methods["V6 repair + guard"]=t=>{const d=repaired(t),g=applyV30_1RoutingGuard(t,d.departments,undefined);return {labels:d.departments,review:d.state!=="ready"||g.hold,reason:g.reason??d.reason}};
methods["V6 postposed chain + scoped guard"]=t=>{const d=chainCandidate(t),g=applyV30_1RoutingGuard(t,d.departments,undefined);const explained=new Set(d.scopes.filter(s=>s.role==="active"||s.role==="consequence").flatMap(s=>s.owners));const exception=d.state==="ready"&&d.reason==="POSTPOSED_CAUSAL_CHAIN"&&g.reason==="THREE_OR_MORE_POSSIBLE_DOMAINS"&&g.reviewCandidates.every(x=>explained.has(x))&&!/\b(?:teen|3|char|chaar|4|five|paanch|5|six|6)\s+(?:alag\s+|independent\s+|separate\s+)?(?:issues?|problems?|masl\w*|shikayat\w*)\b/iu.test(t);return {labels:d.departments,review:d.state!=="ready"||(g.hold&&!exception),reason:exception?"EXPLICIT_CHAIN_ALL_DOMAINS_EXPLAINED":g.reason??d.reason}};

const dir=Deno.args[0];
const raw=await Deno.readTextFile(dir+"/challenge.jsonl");
const manifest=JSON.parse(await Deno.readTextFile(dir+"/manifest.json"));
const sha=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(raw)))).map(x=>x.toString(16).padStart(2,"0")).join("");
if(sha!==manifest.sha256)throw Error("archived challenge hash mismatch");
const rows=raw.trim().split("\n").map(JSON.parse);
if(rows.length!==3000||rows.length!==manifest.n)throw Error("wrong row count");
const output={};
for(const [name,fn] of Object.entries(methods)){
 const records=rows.map(r=>{const start=performance.now();try{const p=fn(r.text),actual=p.review?[]:[...new Set(p.labels)].sort();const correct=!!p.review===!!r.needs_review&&(r.needs_review||JSON.stringify(actual)===JSON.stringify([...r.expected].sort()));return {id:r.id,category:r.category,expected:r.expected,needsReview:r.needs_review,actual,review:p.review,correct,reason:p.reason,ms:performance.now()-start}}catch(e){return {id:r.id,category:r.category,expected:r.expected,needsReview:r.needs_review,actual:[],review:true,correct:false,error:String(e),ms:performance.now()-start}}});
 const stat=r=>({n:r.length,correct:r.filter(x=>x.correct).length,routed:r.filter(x=>!x.review).length,wrong:r.filter(x=>!x.review&&!x.correct).length,requiredReview:r.filter(x=>x.needsReview).length,missedReview:r.filter(x=>x.needsReview&&!x.review).length,falseReview:r.filter(x=>!x.needsReview&&x.review).length,errors:r.filter(x=>x.error).length,p95ms:r.map(x=>x.ms).sort((a,b)=>a-b)[Math.ceil(r.length*.95)-1]});
 const summary={overall:stat(records),categories:Object.fromEntries([...new Set(rows.map(x=>x.category))].map(c=>[c,stat(records.filter(x=>x.category===c))]))};
 output[name]={summary,records};console.log("LARGE_BENCH "+JSON.stringify({name,...summary}));
}
await Deno.writeTextFile("large-challenge-results.json",JSON.stringify({sha256:sha,results:output,limitations:manifest.limitations},null,2));
