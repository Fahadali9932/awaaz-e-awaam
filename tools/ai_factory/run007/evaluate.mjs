import fs from 'node:fs';
import { performance } from 'node:perf_hooks';
import { assessComplaintDraft } from '../../../supabase/functions/_shared/v11-engine.ts';
import { applyV30_1RoutingGuard } from './v30_1-routing-guard.ts';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const rows=p=>fs.readFileSync(p,'utf8').trim().split('\n').map(JSON.parse);
const base=read('supabase/functions/submit-classified-complaint/v11_model.json');
const candidate=read('run007-output/candidate_model.json');
const same=(a,b)=>JSON.stringify([...a].sort())===JSON.stringify([...b].sort());
function run(model, data){
 const cases=data.map(r=>{
  const start=performance.now();
  const u=assessComplaintDraft(r.text,model);
  if(u.state==='invalid')return {r,predicted:[],auto:[],review:true,ms:performance.now()-start};
  let predicted=[...(u.state==='ready'?u.departments:u.prediction.departments)];
  const guard=applyV30_1RoutingGuard(r.text,predicted);
  const review=u.state!=='ready'||u.prediction.needsReview||!predicted.length||guard.hold;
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
const result={baseline_checksum:base.sha256_checksum,candidate_checksum:candidate.sha256_checksum,model_bytes:{baseline:fs.statSync('supabase/functions/submit-classified-complaint/v11_model.json').size,candidate:fs.statSync('run007-output/candidate_model.json').size},sets:{}};
for(const name of ['historical','fresh','safety']){
 const data=rows('run007-output/'+name+'.jsonl');
 result.sets[name]={baseline:run(base,data),candidate:run(candidate,data)};
}
result.production_promotion=false;
result.reason='Offline research only; historical test reused, new synthetic test not human gold. Verify frontend/backend parity, operational and privacy regressions before promotion.';
fs.writeFileSync('run007-output/evaluation.json',JSON.stringify(result,null,2));
for(const [name,s] of Object.entries(result.sets))console.log('BENCHMARK',name,JSON.stringify({baseline:{overall:s.baseline.overall,single:s.baseline.single,dual:s.baseline.dual,causal:s.baseline.causal,review:s.baseline.review,macro_f1:s.baseline.macro_f1},candidate:{overall:s.candidate.overall,single:s.candidate.single,dual:s.candidate.dual,causal:s.candidate.causal,review:s.candidate.review,macro_f1:s.candidate.macro_f1}}));
