import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { assessComplaintDraft } from '../../../supabase/functions/_shared/v11-engine.ts';
const out=process.argv[2];
const model=JSON.parse(fs.readFileSync('supabase/functions/submit-classified-complaint/v11_model.json','utf8'));
const rows=fs.readFileSync(path.join(out,'stress.jsonl'),'utf8').trim().split('\n').map(JSON.parse);
if(rows.length!==136000)throw Error('Wrong corpus size');
const file=fs.openSync(path.join(out,'run004_predictions.jsonl'),'w');
const lat=[];
for(let i=0;i<rows.length;i++){
  const r=rows[i], t=performance.now();
  const state=assessComplaintDraft(r.text,model);lat.push(performance.now()-t);
  const review=state.state!=='ready'||Boolean(state.prediction?.needsReview);
  const departments=review?[]:[...(state.departments||[])].sort();
  const candidates=[...(state.prediction?.departments||[])].sort();
  fs.writeSync(file,JSON.stringify({id:r.id,departments,review,candidates,reason:state.reason??state.prediction?.reviewReason??null})+'\n');
  if((i+1)%10000===0)console.log('Run004 evaluated',i+1);
}
fs.closeSync(file);lat.sort((a,b)=>a-b);
fs.writeFileSync(path.join(out,'run004_runtime.json'),JSON.stringify({p50_ms:lat[Math.floor(lat.length*.5)],p95_ms:lat[Math.floor(lat.length*.95)],peak_rss_mib:process.resourceUsage().maxRSS/1024}));
console.log('Run004 completed',rows.length);
