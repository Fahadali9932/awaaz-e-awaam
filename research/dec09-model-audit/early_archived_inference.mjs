import fs from "node:fs";
import path from "node:path";
import {assessComplaintDraft} from "../../history/supabase/functions/_shared/v11-engine.ts";
import {applyV30_1RoutingGuard} from "../../history/tools/ai_factory/run007/v30_1-routing-guard.ts";
import {evaluatePolicy} from "../../history/tools/ai_factory/run007/run010-policy.mjs";
const root=process.env.RUNNER_TEMP;
const read=p=>JSON.parse(fs.readFileSync(p,"utf8"));
const cases=read(path.join(root,"audit/model-audit-results.json")).cases;
const output={},errors={};
function run(name,fn){
 try{
 const records=cases.map(c=>{const s=performance.now();const p=fn(c.text);const labels=p.review?[]:[...new Set(p.predicted)].sort();return {bucket:c.bucket,expected:c.expected,actual:labels,correct:JSON.stringify(labels)===JSON.stringify(c.expected),ms:performance.now()-s}});
 const stats=r=>({n:r.length,correct:r.filter(x=>x.correct).length,routed:r.filter(x=>x.actual.length).length,wrong:r.filter(x=>x.actual.length&&!x.correct).length,p95ms:r.map(x=>x.ms).sort((a,b)=>a-b)[Math.ceil(r.length*.95)-1]});
 const summary={overall:stats(records),original:stats(records.slice(0,114)),challenge:stats(records.slice(114,140)),verification:stats(records.slice(140)),buckets:Object.fromEntries([...new Set(cases.map(x=>x.bucket))].map(b=>[b,stats(records.filter(x=>x.bucket===b))]))};
 output[name]={summary,records};console.log("EARLY_BENCH "+JSON.stringify({name,...summary}));
 }catch(e){errors[name]=String(e);console.log("EARLY_ERROR "+JSON.stringify({name,error:String(e)}))}
}
function attempt(name,loader){try{run(name,loader())}catch(e){errors[name]=String(e);console.log("EARLY_ERROR "+JSON.stringify({name,error:String(e)}))}}
function legacy(model,threshold=null){return t=>{const u=assessComplaintDraft(t,model);if(u.state==="invalid")return {review:true,predicted:[]};const predicted=u.state==="ready"?u.departments:u.prediction.departments;const guard=applyV30_1RoutingGuard(t,predicted);const third=Object.values(u.prediction.rawProbabilities??{}).filter(Number.isFinite).sort((a,b)=>b-a)[2]??0;return {predicted,review:u.state!=="ready"||u.prediction.needsReview||!predicted.length||predicted.length>2||guard.hold||(threshold!==null&&third>=threshold)}}}
for(const dir of ["run007","run008"])attempt(dir+" archived candidate",()=>legacy(read(path.join(root,dir,"candidate_model.json"))));
for(const name of ["reference_run007","balanced","regularized","focused"])attempt("Run009 "+name,()=>legacy(read(path.join(root,"run009",name+".json"))));
attempt("Run009 frozen selected",()=>{const p=path.join(root,"run009");const cfg=read(path.join(p,"evaluation.json")).chosen;return legacy(read(path.join(p,"candidate_model.json")),cfg.review_third_probability??null)});
attempt("Run010 frozen policy",()=>{const p=path.join(root,"run010");const model=read(path.join(p,"regularized.json"));const cfg=read(path.join(p,"run010-selected-policy.json"));return t=>evaluatePolicy(t,model,cfg)});
fs.writeFileSync("early-archived-results.json",JSON.stringify({output,errors},null,2));console.log("EARLY_TOTAL "+JSON.stringify({completed:Object.keys(output).length,errors}));
