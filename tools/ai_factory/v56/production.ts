// Exact repository production engine; no HTTP calls, database writes, or citizen data.
import {assessComplaintDraft,type V11ModelArtifact} from "../../../supabase/functions/_shared/v11-engine.ts";
import model from "../../../supabase/functions/submit-classified-complaint/v11_model.json" with {type:"json"};
const artifact=model as unknown as V11ModelArtifact;
const [input,output]=Deno.args;
const rows=JSON.parse(await Deno.readTextFile(input));
const preds=[];const times=[];
for(const r of rows.slice(0,10))assessComplaintDraft(r.text,artifact);
for(const r of rows){
  const start=performance.now(),u=assessComplaintDraft(r.text,artifact);
  times.push(performance.now()-start);
  if(u.state==="invalid"){preds.push({id:r.id,departments:[],review:true,reason:u.reason,invalid:true});continue;}
  const p=u.prediction;
  const ds=u.state==="ready"?[...u.departments]:[...p.departments];
  const review=u.state!=="ready"||p.needsReview||ds.length===0;
  preds.push({id:r.id,departments:review?[]:ds.sort(),review,reason:u.state==="ask"?"UNRESOLVED_AMBIGUITY":p.reviewReason??null,state:u.state,candidates:ds});
}
times.sort((a,b)=>a-b);
await Deno.writeTextFile(output,JSON.stringify({preds,p95_ms:times[Math.min(times.length-1,Math.ceil(.95*times.length)-1)],scope:"repository production routing logic without live DB, privacy or geolocation checks"}));
