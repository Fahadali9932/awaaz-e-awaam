/**
 * Export graph-supervised data for offline semantic experiments. All inputs
 * are synthetic. The final set is not used for training or calibration.
 */
import {buildTraining} from "../decision_phase_b/training_graph.ts";
import {buildEvaluation} from "../decision_phase_b/behavioral_eval_graph.ts";
import {buildFresh} from "../decision_phase_b/fresh_graph.ts";
import {verifyPartitions,sha256,DEPTS,type Scenario} from "../decision_phase_b/contracts.ts";
import {decideV4} from "../decision_phase_a/decision_v4.ts";
import {train as trainPrototypes,type Catalog} from "../decision_phase_a/prototypes.ts";
import {assessComplaintDraft,type V11ModelArtifact} from "../../supabase/functions/_shared/v11-engine.ts";
import rawModel from "../../supabase/functions/submit-classified-complaint/v11_model.json" with {type:"json"};
const artifact=rawModel as unknown as V11ModelArtifact;
const [catalogPath,dir]=Deno.args;
if(!catalogPath||!dir)throw Error("usage: catalog output");
const train=buildTraining("train",2400,51733),cal=buildTraining("calibration",360,91733),development=buildEvaluation(600,10973051),challenge=buildFresh();
const integrity=verifyPartitions([train,cal,development,challenge]);
const proto=trainPrototypes(JSON.parse(await Deno.readTextFile(catalogPath)) as Catalog);
const row=(r:Scenario,baseline:boolean)=>{
 const active=r.units.flatMap(u=>u.issues.filter(i=>i.role==="active").map(i=>i.dept));
 const targets=[...DEPTS.map(d=>Number(active.includes(d))),Number(r.expected==="defer")];
 const out={id:r.id,text:r.text,language:r.language,bucket:r.bucket,expected:r.expected,targets,units:r.units.map(u=>({text:u.text,targets:[...DEPTS.map(d=>Number(u.issues.some(i=>i.dept===d&&i.role==="active"))),Number(u.issues.some(i=>i.role==="uncertain"))]}))};
 if(!baseline)return out;
 const v11=assessComplaintDraft(r.text,artifact),v4=decideV4(r.text,artifact,proto,{score:.12,margin:.02});
 return {...out,v11:v11.state==="ready"?v11.departments:"defer",v4:v4.state==="ready"?v4.departments:"defer"};
};
await Deno.mkdir(dir,{recursive:true});
const manifest:Record<string,unknown>={scope:"synthetic only; development and challenge previously inspected by Phase B; new teacher has no access to their labels during fitting",integrity,departments:DEPTS};
for(const [name,rows] of Object.entries({train,cal,development,challenge})){
 const data=JSON.stringify(rows.map(r=>row(r,name==="development"||name==="challenge")));
 await Deno.writeTextFile(dir+"/"+name+".json",data);
 manifest[name]={count:rows.length,sha256:await sha256(data)};
}
await Deno.writeTextFile(dir+"/manifest.json",JSON.stringify(manifest,null,2));
console.log(JSON.stringify(manifest,null,2));
