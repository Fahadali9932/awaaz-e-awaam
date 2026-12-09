import { assessComplaintDraft } from './archive/current-engine.ts';
import { assessComplaintDraft as historicAssess } from './archive/supabase/functions/_shared/v11-engine.ts';
import { evaluatePolicy } from './archive/tools/ai_factory/run007/run010-policy.mjs';

const configs=[
 {id:"run004",name:"Run004",file:"run004.json",engine:"Shared V11 engine"},
 {id:"run006",name:"Run006",file:"run006.json",engine:"Shared V11 engine"},
 {id:"run007",name:"Run007",file:"run007.json",engine:"Historical Run010 evaluation policy (reference)",policy:{}},
 {id:"run009",name:"Run009",file:"run009.json",engine:"Historical Run010 evaluation policy (reference)",policy:{}},
 {id:"run010",name:"Run010",file:"run009.json",engine:"Historical selected Run010 policy",policy:"selected"},
];
export const descriptions=configs.map(({id,name,engine})=>({id,name,engine}));
export async function loadModels(base="./"){
 const files=[...new Set(configs.map(x=>x.file)),"run010-policy.json"];
 const models=Object.fromEntries(await Promise.all(files.map(async name=>{
  const r=await fetch(base+"models/"+name);if(!r.ok)throw Error(name+" unavailable ("+r.status+")");
  return [name,await r.json()];
 })));
 return models;
}
export function compare(text,models){
 return configs.map(c=>{
 const start=performance.now();
 try{
  const artifact=models[c.file];if(!artifact)throw Error("Archived weights unavailable");
  const u=(c.policy===undefined?assessComplaintDraft:historicAssess)(text,artifact);
  const p=u.prediction;
  let predicted=u.state==="ready"?u.departments:p?.departments??[];
  let review=u.state!=="ready"||!predicted.length;
  if(c.policy!==undefined){const r=evaluatePolicy(text,artifact,c.policy==="selected"?models["run010-policy.json"]:c.policy);predicted=r.predicted;review=r.review;}
  return {id:c.id,name:c.name,engine:c.engine,predicted:[...predicted],route:review?[]:[...predicted],review,state:u.state,reason:u.reason??u.question?.id??p?.reviewReason??null,scores:p?.rawProbabilities??{},ms:performance.now()-start};
 }catch(e){return {id:c.id,name:c.name,error:String(e),ms:performance.now()-start};}
 });
}
