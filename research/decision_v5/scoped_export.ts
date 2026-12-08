/** Export independently graph-labeled atomic unit supervision and inferred scopes.
 * The teacher receives normalized text but never oracle labels at inference.
 */
import {buildTraining} from "../decision_phase_b/training_graph.ts";
import {buildEvaluation} from "../decision_phase_b/behavioral_eval_graph.ts";
import {buildFresh} from "../decision_phase_b/fresh_graph.ts";
import {verifyPartitions,sha256,type Scenario,type Dept} from "../decision_phase_b/contracts.ts";
import {normalizeV5} from "./concepts.ts";
import {decideGraph,parseScopes,ownership} from "./graph_engine.ts";
const [dir]=Deno.args;
if(!dir)throw Error("output dir");
const train=buildTraining("train",6000,152551),cal=buildTraining("calibration",600,91733),development=buildEvaluation(2400,10973051),challenge=buildFresh();
const integrity=verifyPartitions([train,cal,development,challenge]);
function oracle(r:Scenario){
 return r.units.flatMap(u=>{
  const a=u.issues.filter(i=>i.role==="active"),other=u.issues.filter(i=>i.role!=="context"&&i.role!=="consequence");
  if(a.length===1&&other.length===1)return [{text:u.text,normal:normalizeV5(u.text),dept:a[0].dept,role:"active"}];
  if(!a.length&&other.length===1&&["denied","resolved","uncertain"].includes(other[0].role))return [{text:u.text,normal:normalizeV5(u.text),dept:other[0].dept,role:other[0].role}];
  return [];
 });
}
function inferred(r:Scenario){
 const graph=decideGraph(r.text),p=parseScopes(r.text);
 const normal=normalizeV5(r.text);
 // Raw normalized fragments are not oracle units. They are only supplied to
 // the candidate's fallback when the strict graph could not bind an owner.
 const fragments=normal.split(/\bseparately\b|[.!?;۔؛\n]+/u).map(t=>t.trim()).filter(Boolean).map(text=>({text,owners:ownership(text).map(x=>x.d)}));
 return {id:r.id,text:r.text,normal,language:r.language,bucket:r.bucket,expected:r.expected,graph,scopes:p.scopes,fragments,oracle:oracle(r)};
}
const neutral=[
 "No one has responded to this report.","Please arrange for the relevant team.","I called the office yesterday.","Nobody has called back.","We are still waiting for assistance.","This is very frustrating.","The family is concerned.","Please investigate promptly.",
 "Bhai, pehle bhi office ko bataya tha.","Koi jawab nahi mila.","Roz ka kaam mushkil ho raha hai.","Janab is par tawajjo dein.","Meherbani karain.","Hum bohat tang aa gaye hain.","Ab kis se baat karein.","Do hafte guzar gaye.",
 "پہلے بھی دفتر کو بتایا تھا۔","کوئی جواب نہیں ملا۔","براہ کرم اس گزارش پر توجہ دیں۔","ہم بہت پریشان ہیں۔","آخر کب تک انتظار کریں۔","متعلقہ عملہ بھیجیں۔"
].map(text=>({text,normal:normalizeV5(text),dept:null,role:"context"}));
const units=new Map<string,{text:string;normal:string;dept:Dept|null;role:string}>();
for(const r of train)for(const u of oracle(r)){
 const prior=units.get(u.normal);
 if(prior&&(prior.dept!==u.dept||prior.role!==u.role))throw Error("conflicting normalized atomic label");
 units.set(u.normal,u);
}
for(const u of neutral)units.set(u.normal,u);
// Include all distinct normalized units up to a deterministic bounded size.
const sorted=[...units.values()].map(async u=>({u,key:await sha256(u.normal)}));
const selected=(await Promise.all(sorted)).sort((a,b)=>a.key.localeCompare(b.key)).map(x=>x.u);
const classes=[...new Set(selected.map(x=>x.role))];
const balanced=classes.flatMap(c=>selected.filter(x=>x.role===c).slice(0,c==="active"?2200:c==="context"?100:700));
const manifest:Record<string,unknown>={scope:"synthetic atomic supervision from graph labels; 6000 training complaints; no final challenge access; same author",integrity,classes:classes.sort()};
await Deno.mkdir(dir,{recursive:true});
for(const [name,value] of Object.entries({units:balanced,cal:cal.map(inferred),development:development.map(inferred),challenge:challenge.map(inferred)})){
 const s=JSON.stringify(value);await Deno.writeTextFile(dir+"/"+name+".json",s);manifest[name]={count:value.length,sha256:await sha256(s)};
}
await Deno.writeTextFile(dir+"/manifest.json",JSON.stringify(manifest,null,2));
console.log(JSON.stringify(manifest,null,2));
