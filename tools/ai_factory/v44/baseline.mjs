import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { assessComplaintDraft } from '../../../supabase/functions/_shared/v11-engine.ts';
const out=process.argv[2];
if (!out) throw Error('Supply experiment output directory');
const model=JSON.parse(fs.readFileSync('supabase/functions/submit-classified-complaint/v11_model.json','utf8'));
const read=(name)=>fs.readFileSync(path.join(out,name),'utf8').trim().split('\n').map(JSON.parse);
function run(rows){
  const scores={}, times=[];
  const results=[];
  for(const row of rows){
    const t=performance.now();
    const state=assessComplaintDraft(row.text,model);
    times.push(performance.now()-t);
    const review=state.state!=='ready'||Boolean(state.prediction?.needsReview);
    const departments=review?[]:[...(state.departments||[])].sort();
    const candidates=[...(state.prediction?.departments||[])].sort();
    const correct=row.review?review:!review&&JSON.stringify(departments)===JSON.stringify([...row.expected].sort());
    for(const k of ['all',row.bucket,...(row.expected.length===1&&!row.review?[row.expected[0]]:[])]){
      const s=scores[k]??={count:0,correct:0,auto:0,correct_auto:0,review_required:0,review_detected:0};
      s.count++;s.correct+=Number(correct);s.auto+=Number(!review);s.correct_auto+=Number(correct&&!review);
      s.review_required+=Number(row.review);s.review_detected+=Number(row.review&&review);
    }
    results.push({departments,review,candidate_departments:candidates,state:state.state,reason:state.reason??state.prediction?.reviewReason??null});
  }
  for(const s of Object.values(scores)){
    s.decision_accuracy=s.correct/s.count;s.auto_route_precision=s.correct_auto/Math.max(s.auto,1);
    s.coverage=s.auto/s.count;s.review_recall=s.review_required?s.review_detected/s.review_required:null;
  }
  times.sort((a,b)=>a-b);
  return {metrics:scores,p50_ms:times[Math.floor(times.length*.5)],p95_ms:times[Math.floor(times.length*.95)],results};
}
const test=read('test.jsonl'),reg=read('regression.jsonl');
const result=run(test), regress=run(reg);
const report={baseline:'production v11_model.json / assessComplaintDraft',test_count:test.length,metrics:result.metrics,p50_ms:result.p50_ms,p95_ms:result.p95_ms,user_regression:reg.map((r,i)=>({...r,...regress.results[i]}))};
fs.writeFileSync(path.join(out,'baseline_metrics.json'),JSON.stringify(report,null,2));
fs.writeFileSync(path.join(out,'baseline_predictions.jsonl'),result.results.map(r=>JSON.stringify(r)).join('\n')+'\n');
console.log('V44_BASELINE_METRICS',JSON.stringify(report));
