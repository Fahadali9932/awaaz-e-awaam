import {analyzeAssertions} from "./assertions.ts";
import {decidePhaseA} from "./engine.ts";
import {cases} from "./challenge.ts";
import {build} from "./stress.ts";
import {type DepartmentId,type V11ModelArtifact} from "../../supabase/functions/_shared/v11-engine.ts";
import model from "../../supabase/functions/submit-classified-complaint/v11_model.json" with {type:"json"};
const artifact=model as unknown as V11ModelArtifact;
type Case={bucket:string;expected:DepartmentId[]|"defer";text:string};
function evaluate(cases:Case[]){
 const rows=cases.map((c,i)=>{
  const d=decidePhaseA(c.text,artifact),a=analyzeAssertions(c.text);
  const state=a.uncertain||!a.coverage||a.active.length===0||a.active.length>2?"review":"ready";
  const correct=(state:string,departments:DepartmentId[])=>c.expected==="defer"?state!=="ready":state==="ready"&&JSON.stringify(c.expected)===JSON.stringify(departments);
  return {id:i,bucket:c.bucket,expected:c.expected,old:{state:d.state,departments:d.departments,reason:d.reason,correct:correct(d.state,d.departments)},assertion:{state,departments:state==="ready"?a.active:[],reason:a.reason,correct:correct(state,state==="ready"?a.active:[]),evidence:a.assertions.map(x=>({d:x.department,s:x.status,r:x.rule}))}};
 });
 return {n:rows.length,oldCorrect:rows.filter(r=>r.old.correct).length,assertionCorrect:rows.filter(r=>r.assertion.correct).length,oldWrongReady:rows.filter(r=>!r.old.correct&&r.old.state==="ready").length,assertionWrongReady:rows.filter(r=>!r.assertion.correct&&r.assertion.state==="ready").length,rows};
}
if(import.meta.main){
 const challenge=evaluate(cases),stress=evaluate(build("evaluation"));
 console.log(JSON.stringify({challenge,stress:{...stress,rows:undefined}},null,2));
}
