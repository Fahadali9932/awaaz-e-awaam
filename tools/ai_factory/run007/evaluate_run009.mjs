import fs from 'node:fs';
import { performance } from 'node:perf_hooks';
import { assessComplaintDraft } from '../../../supabase/functions/_shared/v11-engine.ts';
import { applyV30_1RoutingGuard } from './v30_1-routing-guard.ts';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const rows=p=>fs.readFileSync(p,'utf8').trim().split('\n').map(JSON.parse);
const base=read('supabase/functions/submit-classified-complaint/v11_model.json');
const reference=read('run009-output/reference_run007.json');
const same=(a,b)=>JSON.stringify([...a].sort())===JSON.stringify([...b].sort());
function run(model, data, policy=null){
 const cases=data.map(r=>{
  const start=performance.now();
  const u=assessComplaintDraft(r.text,model);
  if(u.state==='invalid')return {r,predicted:[],auto:[],review:true,ms:performance.now()-start};
  let predicted=[...(u.state==='ready'?u.departments:u.prediction.departments)];
  const guard=applyV30_1RoutingGuard(r.text,predicted);
  const raw=u.prediction.rawProbabilities||{};
  const third=Object.values(raw).filter(Number.isFinite).sort((a,b)=>b-a)[2]||0;
  const additionalHold=policy!==null && third>=policy;
  const review=u.state!=='ready'||u.prediction.needsReview||!predicted.length||predicted.length>2||guard.hold||additionalHold;
  return {r,predicted,auto:review?[]:predicted,review,ms:performance.now()-start};
 });
 function stats(slice){
  const n=slice.length;
  if(!n)return null;
  const ratio=fn=>slice.filter(fn).length/n;
  return {n,exact:ratio(c=>same(c.predicted,c.r.expected)),correct_decision:ratio(c=>c.r.needs_review?c.review:!c.review&&same(c.auto,c.r.expected)),false_extra:ratio(c=>c.predicted.some(d=>!c.r.expected.includes(d))),missed:ratio(c=>c.r.expected.some(d=>!c.predicted.includes(d))),review_rate:ratio(c=>c.review),unsafe_auto:ratio(c=>c.r.needs_review&&!c.review),mean_ms:slice.reduce((s,c)=>s+c.ms,0)/n,p95_ms:[...slice].map(c=>c.ms).sort((a,b)=>a-b)[Math.min(n-1,Math.floor(.95*n))]};
 }
 const labels=base.departments.map(d=>{
  let tp=0,fp=0,fn=0;
  for(const c of cases){const a=c.predicted.includes(d),b=c.r.expected.includes(d);if(a&&b)tp++;else if(a)fp++;else if(b)fn++;}
  return {department:d,f1:2*tp/Math.max(1,2*tp+fp+fn),tp,fp,fn};
 });
 return {overall:stats(cases),single:stats(cases.filter(c=>c.r.expected.length===1&&!c.r.needs_review)),dual:stats(cases.filter(c=>c.r.expected.length===2&&!c.r.needs_review)),causal:stats(cases.filter(c=>/causal|consequence|test_L3/i.test(c.r.category))),review:stats(cases.filter(c=>c.r.needs_review)),macro_f1:labels.reduce((s,x)=>s+x.f1,0)/labels.length,labels,pairs:Object.fromEntries([...new Set(cases.filter(c=>c.r.expected.length===2).map(c=>[...c.r.expected].sort().join('+')))].map(k=>[k,stats(cases.filter(c=>same(c.r.expected,k.split('+'))))]))};
}

const selection=rows('run009-output/selection.jsonl');
const names=['reference_run007','balanced','regularized','focused'];
const models=Object.fromEntries(names.map(n=>[n,read('run009-output/'+n+'.json')]));
const report=[];
for(const name of names){
 for(const policy of [null,0.3,0.45,0.6]){
  const metrics=run(models[name],selection,policy);
  const safe=metrics.review?.correct_decision??0;
  const nonreview=metrics.single.n+metrics.dual.n;
  const utility=(metrics.single.correct_decision*metrics.single.n+metrics.dual.correct_decision*metrics.dual.n)/nonreview;
  report.push({name,policy,score:0.50*utility+0.30*safe+0.20*metrics.overall.exact,utility,safe,metrics});
  console.log('VALIDATION',JSON.stringify({name,policy,utility,safe,score:report.at(-1).score,exact:metrics.overall.exact,macro_f1:metrics.macro_f1}));
 }
}
const ref=report.find(x=>x.name==='reference_run007'&&x.policy===null);
// Limit degradation in correct routable decisions; optimize review and classification
// only on validation. If none qualify retain original reference.
const qualified=report.filter(x=>x.utility>=ref.utility-0.01&&x.safe>=ref.safe&&x.metrics.overall.exact>=ref.metrics.overall.exact-0.005);
qualified.sort((a,b)=>b.score-a.score||b.utility-a.utility);
const chosen=qualified[0]||ref;
const candidate=models[chosen.name];
console.log('SELECTED',JSON.stringify({name:chosen.name,policy:chosen.policy,score:chosen.score,utility:chosen.utility,safe:chosen.safe}));
fs.writeFileSync('run009-output/candidate_model.json',JSON.stringify(candidate));
const result={selection:report,chosen:{name:chosen.name,review_third_probability:chosen.policy},sets:{},production_promotion:false,reason:'Research only. Shared synthetic lineage and repeated benchmark; independent human gold and operational regression required.'};
for(const name of ['historical','fresh','safety']){
 const data=rows('run009-output/'+name+'.jsonl');
 result.sets[name]={baseline:run(base,data),run007:run(reference,data),candidate:run(candidate,data,chosen.policy)};
 console.log('BENCHMARK',name,JSON.stringify(Object.fromEntries(Object.entries(result.sets[name]).map(([k,s])=>[k,{overall:s.overall,single:s.single,dual:s.dual,causal:s.causal,review:s.review,macro_f1:s.macro_f1}]))));
}
fs.writeFileSync('run009-output/evaluation.json',JSON.stringify(result,null,2));
