import {assessComplaintDraft,extractV11Features,predictV11RawProbabilities,type V11ModelArtifact} from "../../../supabase/functions/_shared/v11-engine.ts";
import model from "../../../supabase/functions/submit-classified-complaint/v11_model.json" with {type:"json"};
const artifact=model as unknown as V11ModelArtifact;
const rows=JSON.parse(await Deno.readTextFile(Deno.args[0]));
const preds=[];
for(const r of rows){
  const raw=predictV11RawProbabilities(extractV11Features(r.text,artifact),artifact);
  const u=assessComplaintDraft(r.text,artifact);
  if(u.state==="invalid"){preds.push({id:r.id,departments:[],review:true,raw});continue;}
  const p=u.prediction,ds=u.state==="ready"?[...u.departments]:[...p.departments];
  const review=u.state!=="ready"||p.needsReview||ds.length===0;
  preds.push({id:r.id,departments:review?[]:ds.sort(),review,raw});
}
await Deno.writeTextFile(Deno.args[1],JSON.stringify(preds));
